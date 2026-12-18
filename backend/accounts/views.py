from rest_framework import status
from rest_framework.generics import CreateAPIView, GenericAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from accounts.serializers import (
    RegisterSerializer,
    PasswordResetRequestSerializer,
    PasswordResetConfirmSerializer,
)


# ---------------------------------------------------------------------------
# Registration
# ---------------------------------------------------------------------------

class RegisterView(CreateAPIView):
    """
    POST /api/v1/auth/register/
    Accepts: name, username, email, password, password_confirm
    Returns: created user data (minus password)
    """
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    authentication_classes = []  # No auth required for registration
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {
                'message': 'Account created successfully.',
                'user': {
                    'id': user.id,
                    'username': user.username,
                    'name': user.name,
                    'email': user.email,
                },
            },
            status=status.HTTP_201_CREATED,
        )


# ---------------------------------------------------------------------------
# Password Reset — Request
# ---------------------------------------------------------------------------

class PasswordResetRequestView(GenericAPIView):
    """
    POST /api/v1/auth/password-reset/
    Accepts: email
    Generates a reset token and sends a password reset email to the console.
    """
    serializer_class = PasswordResetRequestSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {'message': 'If an account with that email exists, a reset link has been sent.'},
            status=status.HTTP_200_OK,
        )


# ---------------------------------------------------------------------------
# Password Reset — Confirm
# ---------------------------------------------------------------------------

class PasswordResetConfirmView(GenericAPIView):
    """
    POST /api/v1/auth/password-reset-confirm/
    Accepts: uid, token, new_password
    Validates the token and updates the user's password.
    """
    serializer_class = PasswordResetConfirmSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {'message': 'Password has been reset successfully.'},
            status=status.HTTP_200_OK,
        )


# ---------------------------------------------------------------------------
# Login (rate-limited) and logout
# ---------------------------------------------------------------------------

class ThrottledLoginView(TokenObtainPairView):
    """POST /api/v1/auth/login/ — JWT login, limited per IP against password guessing."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'


class LogoutView(APIView):
    """
    POST /api/v1/auth/logout/
    Accepts: refresh
    Revokes the refresh token so it can't be used to get new access tokens.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        refresh = request.data.get('refresh')
        if not refresh:
            return Response({'refresh': 'This field is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            RefreshToken(refresh).blacklist()
        except TokenError:
            pass  # already expired or revoked: the user is logged out either way
        return Response(status=status.HTTP_205_RESET_CONTENT)
