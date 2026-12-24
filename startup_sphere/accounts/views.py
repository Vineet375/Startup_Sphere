from django.shortcuts import render, redirect
from django.contrib.auth import login
from django.contrib.auth.views import LoginView
from django.urls import reverse_lazy
from .forms import CustomUserCreationForm

def register(request):
    if request.method == 'POST':
        form = CustomUserCreationForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user)
            # Redirect to appropriate dashboard based on role
            from django.utils.http import url_has_allowed_host_and_scheme
            target = request.GET.get('next')
            if target and url_has_allowed_host_and_scheme(target, {request.get_host()}, require_https=request.is_secure()):
                return redirect(target)
            return redirect('dashboard:home')
    else:
        form = CustomUserCreationForm()
    return render(request, 'accounts/register.html', {'form': form})

class CustomLoginView(LoginView):
    template_name = 'accounts/login.html'
    

from django.conf import settings
from django.contrib.auth.views import PasswordResetView


class Recover(PasswordResetView):
    def get_context_data(self, **kwargs):
        return super().get_context_data(mail_unavailable=settings.PRODUCTION and not settings.EMAIL_HOST, **kwargs)

    def form_valid(self, form):
        if settings.PRODUCTION and not settings.EMAIL_HOST:
            return self.form_invalid(form)
        return super().form_valid(form)
