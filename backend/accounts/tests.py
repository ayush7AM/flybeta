from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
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
