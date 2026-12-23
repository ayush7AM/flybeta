from io import StringIO

import requests
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import SimpleTestCase, override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.test import APITestCase
from unittest.mock import patch

User = get_user_model()


class SyncThread:
    """Runs the password-reset email 'thread' immediately so tests can read the outbox."""

    def __init__(self, target, daemon=None):
        self.target = target

    def start(self):
        self.target()


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
                   FRONTEND_URL='https://flybeta.example')
class AuthTests(APITestCase):

    def setUp(self):
        cache.clear()  # fresh rate-limit counters
        self.user = User.objects.create_user(username='kid', email='kid@example.com', password='Sunflower-42')

    def register(self, password):
        return self.client.post('/api/v1/auth/register/', {
            'name': 'New Kid', 'username': 'newkid', 'email': 'new@example.com',
            'password': password, 'password_confirm': password,
        }, format='json')

    def test_weak_password_is_refused(self):
        response = self.register('12345678')
        self.assertEqual(response.status_code, 400)
        self.assertIn('password', response.data)

    def test_good_password_registers(self):
        self.assertEqual(self.register('Purple-Rocket-99').status_code, 201)

    def test_reset_does_not_reveal_who_is_registered(self):
        with patch('threading.Thread', SyncThread):
            known = self.client.post('/api/v1/auth/password-reset/', {'email': 'kid@example.com'}, format='json')
            unknown = self.client.post('/api/v1/auth/password-reset/', {'email': 'nobody@example.com'}, format='json')
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.data, unknown.data)
        self.assertEqual(len(mail.outbox), 1)

    def test_reset_link_uses_frontend_url(self):
        with patch('threading.Thread', SyncThread):
            self.client.post('/api/v1/auth/password-reset/', {'email': 'kid@example.com'}, format='json')
        self.assertIn('https://flybeta.example/reset-password/', mail.outbox[0].body)
        self.assertNotIn('localhost', mail.outbox[0].body)

    @override_settings(EMAIL_IN_BACKGROUND=False)
    def test_reset_without_threads_sends_before_replying(self):
        """On Vercel, work left in a thread would be lost; both cases take the same time."""
        with patch('threading.Thread') as thread, patch('accounts.serializers.time.sleep') as sleep:
            for email in ('kid@example.com', 'nobody@example.com'):
                self.client.post('/api/v1/auth/password-reset/', {'email': email}, format='json')
        thread.assert_not_called()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(sleep.call_count, 2)

    def test_reset_confirm_applies_password_rules(self):
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = default_token_generator.make_token(self.user)
        response = self.client.post('/api/v1/auth/password-reset-confirm/',
                                    {'uid': uid, 'token': token, 'new_password': 'password'}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_logout_revokes_refresh_token(self):
        tokens = self.client.post('/api/v1/auth/login/',
                                  {'username': 'kid', 'password': 'Sunflower-42'}, format='json').data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(self.client.post('/api/v1/auth/logout/', {'refresh': tokens['refresh']},
                                          format='json').status_code, 205)
        self.client.credentials()
        refreshed = self.client.post('/api/v1/auth/refresh/', {'refresh': tokens['refresh']}, format='json')
        self.assertEqual(refreshed.status_code, 401)

    @patch('rest_framework.throttling.ScopedRateThrottle.THROTTLE_RATES',
           {'auth': '3/minute', 'ai': '30/hour', 'capstone': '10/hour'})
    def test_login_is_rate_limited(self):
        codes = [self.client.post('/api/v1/auth/login/', {'username': 'kid', 'password': 'wrong'},
                                  format='json').status_code for _ in range(4)]
        self.assertEqual(codes[-1], 429)


@override_settings(EMAIL_BACKEND='accounts.email_backends.BrevoEmailBackend', BREVO_API_KEY='test-key',
                   DEFAULT_FROM_EMAIL='FlyBeta <hello@flybeta.example>')
class BrevoEmailTests(SimpleTestCase):
    """Production email goes over HTTPS because Render's free plan blocks SMTP."""

    def send(self):
        return mail.get_connection().send_messages(
            [mail.EmailMessage('Reset', 'The link', to=['kid@example.com'])])

    def test_sends_through_the_api(self):
        with patch('accounts.email_backends.requests.post') as post:
            self.assertEqual(self.send(), 1)
        self.assertEqual(post.call_args.kwargs['headers']['api-key'], 'test-key')
        self.assertEqual(post.call_args.kwargs['json'], {
            'sender': {'name': 'FlyBeta', 'email': 'hello@flybeta.example'},
            'to': [{'email': 'kid@example.com'}], 'subject': 'Reset', 'textContent': 'The link',
        })

    def test_refusal_is_an_error_that_says_why(self):
        with patch('accounts.email_backends.requests.post') as post:
            post.return_value.ok = False
            post.return_value.status_code = 400
            post.return_value.text = 'sender not valid'
            with self.assertRaisesMessage(requests.HTTPError, 'sender not valid'):
                self.send()


class LockSupabaseApiTests(APITestCase):
    def test_harmless_on_other_databases(self):
        out = StringIO()
        call_command('lock_supabase_api', stdout=out)
        self.assertIn('nothing to lock', out.getvalue())
