from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils.translation import gettext_lazy as _

class User(AbstractUser):
    ROLE_CHOICES = (
        ('admin', 'Admin'),
        ('founder', 'Founder'),
        ('mentor', 'Mentor'),
        ('investor', 'Investor'),
        ('applicant', 'Applicant'),
    )

    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='founder')
    avatar = models.ImageField(upload_to='avatars/', null=True, blank=True)
    bio = models.TextField(max_length=500, blank=True)
    phone_number = models.CharField(max_length=15, blank=True)

    class Meta(AbstractUser.Meta):
        constraints = [
            models.UniqueConstraint(models.functions.Lower('email'), condition=~models.Q(email=''),
                                    name='unique_account_email'),
        ]

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"


class StoredFile(models.Model):
    """Small private uploads share the database backup and transaction boundary."""
    name = models.CharField(max_length=256, unique=True)
    data = models.BinaryField()
    size = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)
