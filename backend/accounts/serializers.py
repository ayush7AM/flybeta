import logging
import threading
import time

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.core.mail import send_mail
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

User = get_user_model()

RESET_MIN_SECONDS = 3  # see PasswordResetRequestSerializer.save


# ---------------------------------------------------------------------------
# Registration
# ---------------------------------------------------------------------------

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8, style={'input_type': 'password'})
    password_confirm = serializers.CharField(write_only=True, style={'input_type': 'password'})

    class Meta:
        model = User
        fields = ['name', 'username', 'email', 'password', 'password_confirm']

    def validate(self, attrs):
        if attrs['password'] != attrs['password_confirm']:
            raise serializers.ValidationError({'password_confirm': 'Passwords do not match.'})
        # Django's password rules: not too common, not all numbers, not like the username
        candidate = User(username=attrs.get('username', ''), email=attrs.get('email', ''), name=attrs.get('name', ''))
        try:
            validate_password(attrs['password'], user=candidate)
        except DjangoValidationError as e:
            raise serializers.ValidationError({'password': list(e.messages)})
        return attrs

    def create(self, validated_data):
        validated_data.pop('password_confirm')
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


# ---------------------------------------------------------------------------
# Password Reset — Request
# ---------------------------------------------------------------------------

class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def save(self):
        started = time.monotonic()
        user = self._send_link()
        if not settings.EMAIL_IN_BACKGROUND:
            # Take about as long for unknown emails, so timing gives nothing away either
            time.sleep(max(0, RESET_MIN_SECONDS - (time.monotonic() - started)))
        return user

    def _send_link(self):
        # Same response whether or not the email has an account, so the
        # endpoint can't be used to find out who is registered.
        email = self.validated_data['email']
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is None:
            return None

        # Generate token and encoded uid
        token = default_token_generator.make_token(user)
        uid = urlsafe_base64_encode(force_bytes(user.pk))

        # Build the reset URL (frontend will handle this route)
        reset_url = f'{settings.FRONTEND_URL}/reset-password/{uid}/{token}/'

        def _send():
            try:
                send_mail(
                    subject='FlyBeta — Password Reset Request',
                    message=(
                        f'Hi {user.name or user.username},\n\n'
                        f'You requested a password reset for your FlyBeta account.\n\n'
                        f'Click this link to set a new password:\n'
                        f'{reset_url}\n\n'
                        f'If you did not request this, please ignore this email.\n\n'
                        f'— The FlyBeta Team 🚀'
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                )
            except Exception as e:
                logging.getLogger(__name__).error(f'Background email failed: {e}')

        if settings.EMAIL_IN_BACKGROUND:
            threading.Thread(target=_send, daemon=True).start()
        else:
            _send()

        return user


# ---------------------------------------------------------------------------
# Password Reset — Confirm
# ---------------------------------------------------------------------------

class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8, style={'input_type': 'password'})

    def validate(self, attrs):
        try:
            user_id = force_str(urlsafe_base64_decode(attrs['uid']))
            user = User.objects.get(pk=user_id)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            raise serializers.ValidationError({'uid': 'Invalid user identifier.'})

        if not default_token_generator.check_token(user, attrs['token']):
            raise serializers.ValidationError({'token': 'Invalid or expired token.'})

        try:
            validate_password(attrs['new_password'], user=user)
        except DjangoValidationError as e:
            raise serializers.ValidationError({'new_password': list(e.messages)})

        attrs['user'] = user
        return attrs

    def save(self):
        user = self.validated_data['user']
        user.set_password(self.validated_data['new_password'])
        user.save()
        return user
