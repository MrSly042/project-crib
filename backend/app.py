import os
from datetime import timedelta

from dotenv import load_dotenv
from flask import Flask, jsonify, redirect, request
from flask_cors import CORS

from config import Config
from models import ActivityLog, Checkout, Technician, Tool, db, utcnow
from services.sms import send_sms

load_dotenv()

config = Config()


def create_app():
    app = Flask(__name__)
    app.config.from_object(config)
    CORS(app, origins=["http://localhost:5173", "http://127.0.0.1:5173"])

    db.init_app(app)

    with app.app_context():
        db.create_all()
        _seed_demo_data()
        _backfill_logs_from_checkouts()

    register_routes(app)
    return app


def _seed_demo_data():
    if Tool.query.first():
        return
    techs = [
        Technician(name="Alex Rivera", phone="+15551234567"),
        Technician(name="Jordan Kim", phone="+15559876543"),
    ]
    db.session.add_all(techs)
    db.session.flush()
    tools = [
        Tool(barcode="CRIB-001", name="Milwaukee M18 Impact", description="1/4 in hex"),
        Tool(barcode="CRIB-002", name="DeWalt Circular Saw", description="7-1/4 in"),
        Tool(barcode="CRIB-003", name="Fluke 117 Multimeter", description="CAT III 600V"),
    ]
    db.session.add_all(tools)
    db.session.commit()


def _require_cron_token():
    token = request.headers.get("X-Cron-Token")
    if not token or token != config.CRON_TOKEN:
        return jsonify({"error": "Unauthorized"}), 401
    return None


def _get_tool_by_barcode(barcode: str):
    return Tool.query.filter_by(barcode=barcode.strip().upper()).first()


def _log_activity(action, tool, actor_name=None, detail=None, at=None):
    entry = ActivityLog(
        created_at=at or utcnow(),
        action=action,
        tool_name=tool.name if tool else "Unknown tool",
        barcode=tool.barcode if tool else "",
        actor_name=actor_name,
        detail=detail
        or f"{action.replace('_', ' ').title()} {tool.name if tool else ''}".strip(),
    )
    db.session.add(entry)
    return entry


def _backfill_logs_from_checkouts():
    if ActivityLog.query.first():
        return
    for checkout in Checkout.query.order_by(Checkout.checked_out_at.asc()):
        tool = checkout.tool
        tech = checkout.technician
        actor = tech.name if tech else None
        _log_activity(
            "checkout",
            tool,
            actor,
            f"Checked out {tool.name} ({tool.barcode}) to {actor or 'unknown'}",
            at=checkout.checked_out_at,
        )
        if checkout.nudge_sent_at:
            _log_activity(
                "nudge",
                tool,
                actor,
                f"Overdue reminder sent to {actor or 'unknown'} for {tool.name}",
                at=checkout.nudge_sent_at,
            )
        if checkout.returned_at:
            hours = round(checkout.hours_out(), 1)
            _log_activity(
                "return",
                tool,
                actor,
                f"Returned {tool.name} ({tool.barcode}) after {hours}h",
                at=checkout.returned_at,
            )
    db.session.commit()


def register_routes(app):
    @app.get("/")
    def root():
        if config.FLASK_ENV == "production":
            return jsonify(
                {
                    "app": "Project CRIB API",
                    "ui": "Serve the frontend build separately (Vite app).",
                    "health": "/api/v1/health",
                }
            )
        return redirect("http://localhost:5173/")

    @app.get("/api/v1/health")
    def health():
        return jsonify({"status": "ok", "twilio": config.twilio_configured})

    @app.get("/api/v1/tools")
    def list_tools():
        tools = Tool.query.order_by(Tool.name).all()
        return jsonify([t.to_dict() for t in tools])

    @app.post("/api/v1/tools")
    def create_tool():
        data = request.get_json(force=True) or {}
        barcode = (data.get("barcode") or "").strip().upper()
        name = (data.get("name") or "").strip()
        if not barcode or not name:
            return jsonify({"error": "barcode and name are required"}), 400
        if Tool.query.filter_by(barcode=barcode).first():
            return jsonify({"error": "barcode already exists"}), 409
        tool = Tool(
            barcode=barcode,
            name=name,
            description=data.get("description"),
        )
        db.session.add(tool)
        _log_activity(
            "registered",
            tool,
            None,
            f"Added {tool.name} ({tool.barcode}) to inventory",
        )
        db.session.commit()
        return jsonify(tool.to_dict()), 201

    @app.get("/api/v1/tools/<barcode>")
    def get_tool(barcode):
        tool = _get_tool_by_barcode(barcode)
        if not tool:
            return jsonify({"error": "tool not found"}), 404
        return jsonify(tool.to_dict())

    @app.get("/api/v1/technicians")
    def list_technicians():
        return jsonify([t.to_dict() for t in Technician.query.order_by(Technician.name)])

    @app.post("/api/v1/technicians")
    def create_technician():
        data = request.get_json(force=True) or {}
        name = (data.get("name") or "").strip()
        phone = (data.get("phone") or "").strip()
        if not name or not phone:
            return jsonify({"error": "name and phone are required"}), 400
        tech = Technician(name=name, phone=phone)
        db.session.add(tech)
        db.session.commit()
        return jsonify(tech.to_dict()), 201

    @app.post("/api/v1/checkout")
    def checkout_tool():
        data = request.get_json(force=True) or {}
        barcode = (data.get("barcode") or "").strip().upper()
        technician_id = data.get("technician_id")
        if not barcode or not technician_id:
            return jsonify({"error": "barcode and technician_id are required"}), 400

        tool = _get_tool_by_barcode(barcode)
        if not tool:
            return jsonify({"error": "tool not found"}), 404
        if tool.active_checkout:
            return jsonify({"error": "tool is already checked out"}), 409

        tech = db.session.get(Technician, technician_id)
        if not tech:
            return jsonify({"error": "technician not found"}), 404

        checkout = Checkout(tool_id=tool.id, technician_id=tech.id)
        db.session.add(checkout)
        _log_activity(
            "checkout",
            tool,
            tech.name,
            f"Checked out {tool.name} ({tool.barcode}) to {tech.name}",
        )
        db.session.commit()
        return jsonify(checkout.to_dict()), 201

    @app.post("/api/v1/return")
    def return_tool():
        data = request.get_json(force=True) or {}
        barcode = (data.get("barcode") or "").strip().upper()
        if not barcode:
            return jsonify({"error": "barcode is required"}), 400

        tool = _get_tool_by_barcode(barcode)
        if not tool:
            return jsonify({"error": "tool not found"}), 404

        checkout = tool.active_checkout
        if not checkout:
            return jsonify({"error": "tool is not checked out"}), 409

        checkout.returned_at = utcnow()
        hours = round(checkout.hours_out(), 1)
        actor = checkout.technician.name if checkout.technician else None
        _log_activity(
            "return",
            tool,
            actor,
            f"Returned {tool.name} ({tool.barcode}) after {hours}h"
            + (f" by {actor}" if actor else ""),
        )
        db.session.commit()
        return jsonify(checkout.to_dict())

    @app.post("/api/v1/transfer")
    def transfer_tool():
        data = request.get_json(force=True) or {}
        barcode = (data.get("barcode") or "").strip().upper()
        new_technician_id = data.get("technician_id")
        if not barcode or not new_technician_id:
            return jsonify({"error": "barcode and technician_id are required"}), 400

        tool = _get_tool_by_barcode(barcode)
        if not tool:
            return jsonify({"error": "tool not found"}), 404

        checkout = tool.active_checkout
        if not checkout:
            return jsonify({"error": "tool is not checked out"}), 409

        new_tech = db.session.get(Technician, new_technician_id)
        if not new_tech:
            return jsonify({"error": "technician not found"}), 404

        from_name = checkout.technician.name if checkout.technician else "unknown"
        checkout.returned_at = utcnow()
        new_checkout = Checkout(tool_id=tool.id, technician_id=new_tech.id)
        db.session.add(new_checkout)
        _log_activity(
            "transfer",
            tool,
            new_tech.name,
            f"Transferred {tool.name} ({tool.barcode}) from {from_name} to {new_tech.name}",
        )
        db.session.commit()
        return jsonify(new_checkout.to_dict()), 201

    @app.get("/api/v1/logs")
    def list_logs():
        try:
            limit = min(int(request.args.get("limit", 50)), 200)
        except ValueError:
            limit = 50
        action = (request.args.get("action") or "").strip().lower()
        query = ActivityLog.query
        if action:
            query = query.filter_by(action=action)
        rows = query.order_by(ActivityLog.created_at.desc()).limit(limit).all()
        return jsonify([row.to_dict() for row in rows])

    @app.get("/api/v1/checkouts/active")
    def active_checkouts():
        rows = Checkout.query.filter_by(returned_at=None).order_by(
            Checkout.checked_out_at.desc()
        )
        return jsonify([c.to_dict() for c in rows])

    @app.post("/api/v1/cron/nudge")
    def cron_nudge():
        auth_err = _require_cron_token()
        if auth_err:
            return auth_err

        cutoff = utcnow() - timedelta(hours=config.NUDGE_HOURS)
        overdue = (
            Checkout.query.filter(
                Checkout.returned_at.is_(None),
                Checkout.nudge_sent_at.is_(None),
                Checkout.checked_out_at <= cutoff,
            )
            .all()
        )

        sent = []
        for checkout in overdue:
            tech = checkout.technician
            tool = checkout.tool
            body = (
                f"[CRIB] Reminder: '{tool.name}' (barcode {tool.barcode}) has been "
                f"checked out for over {config.NUDGE_HOURS} hours. Please return or "
                f"transfer it."
            )
            send_sms(tech.phone, body, config)
            checkout.nudge_sent_at = utcnow()
            _log_activity(
                "nudge",
                tool,
                tech.name,
                f"Overdue reminder sent to {tech.name} for {tool.name} ({tool.barcode})",
            )
            sent.append(checkout.to_dict())

        db.session.commit()
        return jsonify({"nudges_sent": len(sent), "checkouts": sent})

    @app.post("/api/v1/test/simulate-overdue")
    def simulate_overdue():
        if config.FLASK_ENV == "production":
            return jsonify({"error": "not available in production"}), 403

        data = request.get_json(force=True) or {}
        barcode = (data.get("barcode") or "CRIB-001").strip().upper()
        technician_id = data.get("technician_id")

        tool = _get_tool_by_barcode(barcode)
        if not tool:
            return jsonify({"error": "tool not found"}), 404

        if tool.active_checkout:
            db.session.delete(tool.active_checkout)
            db.session.flush()

        if technician_id:
            tech = db.session.get(Technician, technician_id)
        else:
            tech = Technician.query.first()
        if not tech:
            return jsonify({"error": "no technician available"}), 400

        past = utcnow() - timedelta(hours=50)
        checkout = Checkout(
            tool_id=tool.id,
            technician_id=tech.id,
            checked_out_at=past,
        )
        db.session.add(checkout)
        _log_activity(
            "overdue_sim",
            tool,
            tech.name,
            f"Time-travel: {tool.name} ({tool.barcode}) marked 50h overdue under {tech.name}",
            at=past,
        )
        db.session.commit()
        return jsonify(
            {
                "message": "Overdue checkout created (50 hours ago)",
                "checkout": checkout.to_dict(),
                "next_step": (
                    "POST /api/v1/cron/nudge with header X-Cron-Token to trigger SMS"
                ),
            }
        ), 201


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=config.FLASK_ENV != "production")
