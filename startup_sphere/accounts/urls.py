from django.urls import path
from django.contrib.auth.views import LogoutView
from . import views
from django.contrib.auth import views as auth
from django.urls import reverse_lazy

app_name = 'accounts'

urlpatterns = [
    path('reset/', views.Recover.as_view(template_name='accounts/recovery.html',
        email_template_name='accounts/reset_email.txt', success_url=reverse_lazy('accounts:reset_sent')), name='reset'),
    path('reset/sent/', auth.PasswordResetDoneView.as_view(template_name='accounts/recovery.html'), name='reset_sent'),
    path('reset/confirm/<uidb64>/<token>/', auth.PasswordResetConfirmView.as_view(
        template_name='accounts/recovery.html', success_url=reverse_lazy('accounts:reset_done')), name='reset_confirm'),
    path('reset/done/', auth.PasswordResetCompleteView.as_view(template_name='accounts/recovery.html'), name='reset_done'),
    path('register/', views.register, name='register'),
    path('login/', views.CustomLoginView.as_view(), name='login'),
    path('logout/', LogoutView.as_view(next_page='core:landing'), name='logout'),
]
