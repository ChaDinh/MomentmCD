import re
from django.contrib.auth.models import User
from rest_framework import serializers

_EMAIL_RE = re.compile(
    r'^[a-zA-Z0-9]([a-zA-Z0-9._%+\-]*[a-zA-Z0-9])?'   # local part
    r'@'
    r'[a-zA-Z0-9]([a-zA-Z0-9\-]*[a-zA-Z0-9])?'         # domain label
    r'(\.[a-zA-Z0-9]([a-zA-Z0-9\-]*[a-zA-Z0-9])?)*'    # sub-domains
    r'\.[a-zA-Z]{2,}$'                                   # TLD ≥ 2 chars
)


class SignupSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)
    full_name = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ['full_name', 'email', 'password', 'confirm_password']

    def validate_email(self, value):
        value = value.strip().lower()
        if '..' in value:
            raise serializers.ValidationError('Email address contains consecutive dots.')
        if not _EMAIL_RE.match(value):
            raise serializers.ValidationError('Enter a valid email address.')
        return value

    def validate_password(self, value):
        if len(value) < 8:
            raise serializers.ValidationError('Password must be at least 8 characters.')
        if not re.search(r'[A-Z]', value):
            raise serializers.ValidationError('Password must contain at least one uppercase letter.')
        if not re.search(r'[0-9]', value):
            raise serializers.ValidationError('Password must contain at least one number.')
        if not re.search(r'[^a-zA-Z0-9]', value):
            raise serializers.ValidationError('Password must contain at least one special character.')
        return value

    def validate(self, data):
        if data['password'] != data['confirm_password']:
            raise serializers.ValidationError('Passwords do not match.')
        if User.objects.filter(email=data['email']).exists():
            raise serializers.ValidationError('Email already registered.')
        return data

    def create(self, validated_data):
        full_name = validated_data.pop('full_name')
        validated_data.pop('confirm_password')
        first_name, *last_name = full_name.split()
        user = User.objects.create_user(
            username=validated_data['email'],
            email=validated_data['email'],
            password=validated_data['password'],
            first_name=first_name,
            last_name=' '.join(last_name)
        )
        return user