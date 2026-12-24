from datetime import timedelta
from smtplib import SMTPException

from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core import signing
from django.core.exceptions import PermissionDenied
from django.core.mail import send_mail
from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST

from core.models import User
from .access import visible_startups
from .forms import InterviewForm
from .models import Activity, Idea, Interview, Notification, Startup, TeamMember


@login_required
@require_POST
def switch_workspace(request, startup_id):
    startup = get_object_or_404(visible_startups(request.user), pk=startup_id)
    request.session['workspace'] = startup.pk
    return redirect('incubator:startup_detail_id', startup.pk)


@login_required
@require_POST
@transaction.atomic
def decide_idea(request, idea_id):
    idea = get_object_or_404(Idea.objects.select_for_update(), pk=idea_id)
    if request.user != idea.startup.mentor and request.user.role != 'admin':
        raise PermissionDenied
    decision = request.POST.get('decision')
    reason = request.POST.get('reason', '').strip()
    if idea.status != 'under_review' or decision not in ('approved', 'rejected') or not 1 <= len(reason) <= 2000:
        messages.error(request, 'Review the idea first and supply a reason for your decision.')
        return redirect('incubator:idea_detail', idea.pk)
    idea.status, idea.reviewer = decision, request.user
    idea.decision_at, idea.decision_reason = timezone.now(), reason
    idea.save()
    title = f'Idea {decision}'
    Activity.objects.create(startup=idea.startup, user=request.user, activity_type='idea_decision',
                            description=f'{title} — {idea.title}')
    Notification.objects.create(recipient=idea.startup.founder, actor=request.user, startup=idea.startup,
        title=title, message=idea.title, notification_type='idea_decision',
        link_url=reverse('incubator:idea_detail', args=[idea.pk]))
    messages.success(request, 'Your decision has been recorded.')
    return redirect('incubator:idea_detail', idea.pk)


def issue_invitation(request, startup, form):
    email = form.cleaned_data['email'].strip().lower()
    Startup.objects.select_for_update().get(pk=startup.pk)
    members = startup.team_members
    existing = User.objects.filter(email__iexact=email).first()
    if email == request.user.email.lower():
        messages.error(request, 'You cannot invite yourself.')
    elif existing and members.filter(user=existing).exists():
        messages.error(request, 'This user is already on the team or has a pending invitation.')
    elif members.filter(invited_email__iexact=email, status='pending').exists():
        messages.warning(request, 'Invitation pending. Revoke it before sending another.')
    else:
        member = form.save(commit=False)
        member.startup, member.invited_email, member.user = startup, email, existing
        member.save()
        Activity.objects.create(startup=startup, user=request.user,
            activity_type='pending_invitation_created', description='Team invitation created.')
        token = signing.dumps([member.pk, email, member.created_at.isoformat()], salt='team-invite')
        path = reverse('incubator:respond_invite', args=[token])
        url = request.build_absolute_uri(path)
        request.session['invite_url'] = url
        delivered = False
        if settings.EMAIL_HOST:
            try:
                delivered = send_mail('StartupSphere invitation',
                    f'You have been invited to join {startup.name}. Review the invitation within seven days at {url}',
                    None, [email])
            except (SMTPException, OSError):
                pass
        if delivered:
            messages.success(request, 'Invitation sent. The link expires in seven days.')
        else:
            messages.info(request, 'Invitation created. Share the private link below directly with the invitee.')
    return redirect('incubator:team_list')


@login_required
@transaction.atomic
def respond_invite(request, token):
    try:
        pk, email, issued = signing.loads(token, max_age=timedelta(days=7), salt='team-invite')
    except signing.BadSignature:
        raise Http404
    member = get_object_or_404(TeamMember.objects.select_for_update(), pk=pk, status='pending')
    if (request.user.email.lower() != email or member.invited_email != email
            or member.created_at.isoformat() != issued or member.user_id not in (None, request.user.pk)):
        raise PermissionDenied
    if request.method == 'POST':
        if request.POST.get('action') == 'accept':
            if member.startup.team_members.filter(user=request.user, status='active').exists():
                member.delete()
                return redirect('dashboard:home')
            member.user, member.joined_at, member.status = request.user, timezone.now(), 'active'
            member.save()
            request.session['workspace'] = member.startup_id
            Activity.objects.create(startup=member.startup, user=request.user,
                activity_type='team_member_added', description=f'{request.user.username} joined the team.')
            Notification.objects.create(recipient=member.startup.founder, actor=request.user,
                startup=member.startup, notification_type='team_member_added', title='Invitation accepted',
                message=f'{request.user.username} joined your team.',
                link_url=reverse('incubator:team_list_id', args=[member.startup_id]))
            return redirect('incubator:startup_detail_id', member.startup_id)
        if request.POST.get('action') == 'decline':
            member.delete()
            return redirect('dashboard:home')
    return render(request, 'incubator/invitation.html', {'member': member})


@login_required
@transaction.atomic
def interview_update(request, interview_id):
    meeting = get_object_or_404(Interview.objects.select_for_update(), pk=interview_id)
    app = meeting.application
    if request.user != app.job.startup.founder:
        raise PermissionDenied
    if meeting.status != 'scheduled' or app.status in ('withdrawn', 'hired', 'rejected'):
        return redirect('incubator:job_application_detail', app.pk)
    form = InterviewForm(request.POST or None, instance=meeting)
    if request.method == 'POST':
        action = request.POST.get('action')
        if action in ('cancelled','completed'):
            meeting.status = action
            meeting.save(update_fields=['status'])
        elif form.is_valid():
            form.save()
            action = 'rescheduled'
        else:
            return render(request, 'incubator/interview_form.html', {'form': form, 'app': app})
        Notification.objects.create(recipient=app.applicant, actor=request.user, startup=app.job.startup,
            notification_type='interview_updated', title=f'Interview {action}', message=app.job.title,
            link_url=reverse('incubator:job_application_detail', args=[app.pk]))
        return redirect('incubator:job_application_detail', app.pk)
    return render(request, 'incubator/interview_form.html', {'form': form, 'app': app})
