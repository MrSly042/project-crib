from datetime import datetime, timezone

from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc)


class Technician(db.Model):
    __tablename__ = "technicians"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(20), nullable=False, unique=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    checkouts = db.relationship(
        "Checkout",
        back_populates="technician",
        lazy=True,
        foreign_keys="Checkout.technician_id",
    )

    def to_dict(self):
        return {"id": self.id, "name": self.name, "phone": self.phone}


class Tool(db.Model):
    __tablename__ = "tools"

    id = db.Column(db.Integer, primary_key=True)
    barcode = db.Column(db.String(64), unique=True, nullable=False, index=True)
    name = db.Column(db.String(200), nullable=False)
    description = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    checkouts = db.relationship("Checkout", back_populates="tool", lazy=True)

    @property
    def active_checkout(self):
        return (
            Checkout.query.filter_by(tool_id=self.id, returned_at=None)
            .order_by(Checkout.checked_out_at.desc())
            .first()
        )

    def to_dict(self):
        checkout = self.active_checkout
        return {
            "id": self.id,
            "barcode": self.barcode,
            "name": self.name,
            "description": self.description,
            "status": "checked_out" if checkout else "available",
            "checked_out_at": checkout.checked_out_at.isoformat() if checkout else None,
            "technician": checkout.technician.to_dict() if checkout else None,
        }


class Checkout(db.Model):
    __tablename__ = "checkouts"

    id = db.Column(db.Integer, primary_key=True)
    tool_id = db.Column(db.Integer, db.ForeignKey("tools.id"), nullable=False)
    technician_id = db.Column(
        db.Integer, db.ForeignKey("technicians.id"), nullable=False
    )
    checked_out_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    returned_at = db.Column(db.DateTime)
    nudge_sent_at = db.Column(db.DateTime)
    tool = db.relationship("Tool", back_populates="checkouts")
    technician = db.relationship(
        "Technician",
        back_populates="checkouts",
        foreign_keys=[technician_id],
    )

    def hours_out(self):
        end = self.returned_at or utcnow()
        start = self.checked_out_at
        if start.tzinfo and end.tzinfo is None:
            end = end.replace(tzinfo=timezone.utc)
        elif start.tzinfo is None and end.tzinfo:
            start = start.replace(tzinfo=timezone.utc)
        return (end - start).total_seconds() / 3600

    def to_dict(self):
        return {
            "id": self.id,
            "tool": self.tool.to_dict() if self.tool else None,
            "technician": self.technician.to_dict() if self.technician else None,
            "checked_out_at": self.checked_out_at.isoformat(),
            "returned_at": self.returned_at.isoformat() if self.returned_at else None,
            "nudge_sent_at": self.nudge_sent_at.isoformat() if self.nudge_sent_at else None,
            "hours_out": round(self.hours_out(), 1),
        }


class ActivityLog(db.Model):
    __tablename__ = "activity_logs"

    id = db.Column(db.Integer, primary_key=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    action = db.Column(db.String(32), nullable=False, index=True)
    tool_name = db.Column(db.String(200), nullable=False)
    barcode = db.Column(db.String(64), nullable=False, index=True)
    actor_name = db.Column(db.String(120))
    detail = db.Column(db.String(500), nullable=False)

    def to_dict(self):
        stamp = self.created_at
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        return {
            "id": self.id,
            "created_at": stamp.isoformat(),
            "action": self.action,
            "tool_name": self.tool_name,
            "barcode": self.barcode,
            "actor_name": self.actor_name,
            "detail": self.detail,
        }
