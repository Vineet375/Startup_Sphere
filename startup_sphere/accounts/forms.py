from django import forms
from django.contrib.auth.forms import UserCreationForm
from core.models import User

class EmailMixin:
    def clean_email(self):
        email = self.cleaned_data['email'].strip().lower()
        if not email or User.objects.filter(email__iexact=email).exclude(pk=self.instance.pk).exists():
            raise forms.ValidationError('Enter a unique email address.')
        return email


class CustomUserCreationForm(EmailMixin, UserCreationForm):
    email = forms.EmailField()
    # Override role choices to exclude 'admin'
    ROLE_CHOICES = (
        ('founder', 'Founder'),
        ('mentor', 'Mentor'),
        ('investor', 'Investor'),
        ('applicant', 'Applicant'),
    )
    role = forms.ChoiceField(choices=ROLE_CHOICES, widget=forms.Select(attrs={'class': 'form-select'}))

    class Meta(UserCreationForm.Meta):
        model = User
        fields = ('username', 'email', 'first_name', 'last_name', 'role')

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field_name, field in self.fields.items():
            if field_name != 'role':
                field.widget.attrs.update({'class': 'form-control'})

class UserProfileForm(EmailMixin, forms.ModelForm):
    email = forms.EmailField()

    def clean_avatar(self):
        from core.uploads import validate_image
        return validate_image(self.cleaned_data.get('avatar'))

    class Meta:
        model = User
        fields = ('first_name', 'last_name', 'email', 'phone_number', 'bio', 'avatar')
        
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.widget.attrs.update({'class': 'form-control'})
