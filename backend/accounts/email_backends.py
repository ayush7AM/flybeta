"""
Sends email through Brevo's web API instead of SMTP.

Render's free plan blocks the SMTP ports (25, 465, 587), so Gmail and other
SMTP accounts can't work there. Brevo's API uses normal HTTPS.
https://developers.brevo.com/reference/sendtransacemail
"""
from email.utils import parseaddr

import requests
from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend

API_URL = 'https://api.brevo.com/v3/smtp/email'
TIMEOUT_SECONDS = 15


class BrevoEmailBackend(BaseEmailBackend):
    """Plain-text messages only, which is all FlyBeta sends."""

    def send_messages(self, email_messages):
        sent = 0
        for message in email_messages or []:
            if not message.to:
                continue
            try:
                self._send(message)
                sent += 1
            except requests.RequestException:
                if not self.fail_silently:
                    raise
        return sent

    def _send(self, message):
        name, address = parseaddr(message.from_email)
        response = requests.post(
            API_URL,
            headers={'api-key': settings.BREVO_API_KEY, 'accept': 'application/json'},
            json={
                'sender': {'name': name or 'FlyBeta', 'email': address},
                'to': [{'email': parseaddr(to)[1]} for to in message.to],
                'subject': message.subject,
                'textContent': message.body,
            },
            timeout=TIMEOUT_SECONDS,
        )
        if not response.ok:
            # Brevo's answer says what is wrong (bad key, sender not verified, ...)
            raise requests.HTTPError(
                f'Brevo refused the email ({response.status_code}): {response.text[:300]}', response=response,
            )
