from config import Config


def send_sms(to: str, body: str, config: Config) -> bool:
    """Send SMS via Twilio or mock to console when credentials are missing."""
    if not config.twilio_configured:
        print("\n" + "=" * 50)
        print("[MOCK SMS SENT]")
        print(f"  To:   {to}")
        print(f"  Body: {body}")
        print("=" * 50 + "\n")
        return True

    from twilio.rest import Client

    client = Client(config.TWILIO_ACCOUNT_SID, config.TWILIO_AUTH_TOKEN)
    client.messages.create(
        body=body,
        from_=config.TWILIO_FROM_NUMBER,
        to=to,
    )
    return True
