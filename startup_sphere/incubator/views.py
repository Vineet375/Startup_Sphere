from django.shortcuts import render, redirect, get_object_or_404
from django.urls import reverse
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.contrib import messages
from django.utils import timezone
from .models import Startup, Idea, Feedback, Milestone, Activity, Notification
from .forms import StartupForm, IdeaForm, FeedbackForm, MilestoneForm


from .models import TeamMember, Document, DirectMessage
from .forms import TeamMemberInviteForm, TeamMemberUpdateForm, DocumentForm

from django.db import transaction
from django.views.decorators.http import require_POST
from django.db.models import Q, Sum, Count
from django.core.paginator import Paginator
from .access import get_active_startup, owned_startup, is_active_team_member, visible_startups


@login_required
def startup_detail(request, startup_id=None):
    if startup_id:
        startup = get_object_or_404(Startup, id=startup_id)
        is_founder = request.user == startup.founder
        is_mentor = request.user == startup.mentor
        is_admin = request.user.role == 'admin'
        is_team = is_active_team_member(request.user, startup)
        if not (is_founder or is_mentor or is_admin or is_team):
            raise PermissionDenied("You do not have permission to view this startup.")
    else:
        startup = get_active_startup(request.user, request.session)
        if not startup and request.user.role != 'founder':
            return redirect('dashboard:home')
        if not startup:
            messages.info(request, "You haven't registered a startup yet.")
            return redirect('incubator:register_startup')
        
        is_founder = request.user == startup.founder
        is_mentor = request.user == startup.mentor
        is_admin = request.user.role == 'admin'
        is_team = is_active_team_member(request.user, startup)
            
    milestones = startup.milestones.all().order_by('target_date')
    
    # Milestone stats
    total = milestones.count()
    completed = milestones.filter(status='completed').count()
    milestone_stats = {
        'total': total,
        'pending': milestones.filter(status='pending').count(),
        'in_progress': milestones.filter(status='in_progress').count(),
        'completed': completed,
        'percentage': int((completed / total * 100)) if total > 0 else 0
    }
    
    # Visible ideas
    visible_ideas = startup.ideas.all().order_by('-created_at')
    
    # Recent activity
    recent_activity = startup.activities.all().order_by('-created_at')[:5]
    
    return render(request, 'incubator/startup_detail.html', {
        'startup': startup, 
        'milestones': milestones,
        'milestone_stats': milestone_stats,
        'visible_ideas': visible_ideas,
        'recent_activity': recent_activity,
        'is_founder': is_founder,
        'is_mentor': is_mentor,
        'is_admin': is_admin,
        'is_team': is_team
    })

@login_required
@transaction.atomic
def register_startup(request):
    if request.user.role != 'founder':
        raise PermissionDenied
    User.objects.select_for_update().get(pk=request.user.pk)
    if hasattr(request.user, 'startup'):
        messages.info(request, "You have already registered a startup.")
        return redirect('incubator:startup_detail')
        
    if request.method == 'POST':
        form = StartupForm(request.POST, request.FILES)
        if form.is_valid():
            startup = form.save(commit=False)
            startup.founder = request.user
            startup.save()
            request.session['workspace'] = startup.pk
            Activity.objects.create(
                startup=startup,
                user=request.user,
                activity_type='startup_registered',
                description=f'Startup "{startup.name}" was registered.'
            )
            messages.success(request, "Your startup has been registered successfully!")
            return redirect('incubator:startup_detail')
    else:
        form = StartupForm()
        
    return render(request, 'incubator/startup_form.html', {'form': form, 'is_edit': False})

@login_required
def startup_edit(request):
    try:
        startup = request.user.startup
    except Startup.DoesNotExist:
        messages.error(request, "You do not have a startup to edit.")
        return redirect('incubator:register_startup')
        
    if request.method == 'POST':
        form = StartupForm(request.POST, request.FILES, instance=startup)
        if form.is_valid():
            form.save()
            messages.success(request, "Startup details updated successfully!")
            return redirect('incubator:startup_detail')
    else:
        form = StartupForm(instance=startup)
        
    return render(request, 'incubator/startup_form.html', {'form': form, 'is_edit': True})

@login_required
def idea_list(request):
    startup = get_active_startup(request.user, request.session)
    if not startup:
        if request.user.role == 'founder':
            messages.info(request, "You must register a startup before managing ideas.")
            return redirect('incubator:register_startup')
        else:
            messages.error(request, "You are not associated with any startup.")
            return redirect('dashboard:home')
            
    ideas = Paginator(startup.ideas.order_by('-updated_at', '-pk'), 24).get_page(request.GET.get('page'))
        
    return render(request, 'incubator/idea_list.html', {'ideas': ideas, 'startup': startup})

@login_required
def idea_detail(request, idea_id):
    idea = get_object_or_404(Idea, id=idea_id)
    startup = idea.startup
    is_founder = request.user == startup.founder
    is_mentor = request.user == startup.mentor
    is_admin = request.user.role == 'admin'
    is_team = is_active_team_member(request.user, startup)
    if not (is_founder or is_mentor or is_admin or is_team):
        raise PermissionDenied("You do not have permission to view this idea.")
        
    feedbacks = idea.feedbacks.all().order_by('-created_at')
    feedback_form = FeedbackForm() if request.user == idea.startup.mentor else None
    
    return render(request, 'incubator/idea_detail.html', {
        'idea': idea, 
        'feedbacks': feedbacks, 
        'feedback_form': feedback_form
    })

@login_required
@transaction.atomic
def idea_create(request):
    try:
        startup = request.user.startup
    except Startup.DoesNotExist:
        messages.error(request, "You must register a startup before creating an idea.")
        return redirect('incubator:register_startup')
        
    if request.method == 'POST':
        form = IdeaForm(request.POST)
        if form.is_valid():
            idea = form.save(commit=False)
            idea.startup = startup
            idea.creator = request.user
            
            if 'submit' in request.POST:
                idea.status = 'submitted'
                idea.submitted_at = timezone.now()
                idea.save()
                
                Activity.objects.create(
                    startup=startup,
                    user=request.user,
                    activity_type='idea_submitted',
                    description=f'Idea "{idea.title}" was submitted.'
                )
                if startup.mentor:
                    Notification.objects.create(
                        recipient=startup.mentor,
                        actor=request.user,
                        startup=startup,
                        title="Idea Submitted",
                        message=f"{startup.name} has submitted a new idea: {idea.title}.",
                        notification_type='idea_submitted',
                        link_url=reverse('incubator:idea_detail', args=[idea.id])
                    )
                messages.success(request, "Your idea has been submitted successfully!")
            else:
                idea.status = 'draft'
                idea.save()
                messages.success(request, "Your idea has been saved as a draft.")
                
            return redirect('incubator:idea_list')
    else:
        form = IdeaForm()
        
    return render(request, 'incubator/idea_form.html', {'form': form, 'is_edit': False})

@login_required
@transaction.atomic
@transaction.atomic
def idea_edit(request, idea_id):
    idea = get_object_or_404(Idea.objects.select_for_update(), id=idea_id, creator=request.user, startup__in=visible_startups(request.user))
    
    if idea.status != 'draft':
        messages.error(request, "You can only edit ideas that are in draft status.")
        return redirect('incubator:idea_detail', idea_id=idea.id)
        
    if request.method == 'POST':
        form = IdeaForm(request.POST, instance=idea)
        if form.is_valid():
            idea = form.save(commit=False)
            
            if 'submit' in request.POST:
                idea.status = 'submitted'
                idea.submitted_at = timezone.now()
                Activity.objects.create(
                    startup=idea.startup,
                    user=request.user,
                    activity_type='idea_submitted',
                    description=f'Idea "{idea.title}" was submitted.'
                )
                if idea.startup.mentor:
                    Notification.objects.create(
                        recipient=idea.startup.mentor,
                        actor=request.user,
                        startup=idea.startup,
                        title="Idea Submitted",
                        message=f"{idea.startup.name} has submitted a new idea: {idea.title}.",
                        notification_type='idea_submitted',
                        link_url=reverse('incubator:idea_detail', args=[idea.id])
                    )
                messages.success(request, "Your idea has been submitted successfully!")
            else:
                messages.success(request, "Your draft has been updated.")
                
            idea.save()
            return redirect('incubator:idea_list')
    else:
        form = IdeaForm(instance=idea)
        
    return render(request, 'incubator/idea_form.html', {'form': form, 'is_edit': True})

@login_required
@transaction.atomic
@transaction.atomic
def idea_submit(request, idea_id):
    idea = get_object_or_404(Idea.objects.select_for_update(), id=idea_id, creator=request.user, startup__in=visible_startups(request.user))
    
    if idea.status != 'draft':
        messages.error(request, "This idea is already submitted.")
        return redirect('incubator:idea_detail', idea_id=idea.id)
        
    if request.method == 'POST':
        idea.status = 'submitted'
        idea.submitted_at = timezone.now()
        idea.save()
        Activity.objects.create(
            startup=idea.startup,
            user=request.user,
            activity_type='idea_submitted',
            description=f'Idea "{idea.title}" was submitted.'
        )
        if idea.startup.mentor:
            Notification.objects.create(
                recipient=idea.startup.mentor,
                actor=request.user,
                startup=idea.startup,
                title="Idea Submitted",
                message=f"{idea.startup.name} has submitted a new idea: {idea.title}.",
                notification_type='idea_submitted',
                link_url=reverse('incubator:idea_detail', args=[idea.id])
            )
        messages.success(request, "Your idea has been submitted successfully!")
        return redirect('incubator:idea_list')
        
    return render(request, 'incubator/idea_submit_confirm.html', {'idea': idea})

@login_required
@require_POST
def add_feedback(request, idea_id):
    idea = get_object_or_404(Idea, id=idea_id)
    if request.user != idea.startup.mentor:
        raise PermissionDenied("Only the assigned mentor can provide feedback.")
        
    if request.method == 'POST':
        form = FeedbackForm(request.POST)
        if form.is_valid():
            feedback = form.save(commit=False)
            feedback.idea = idea
            feedback.mentor = request.user
            feedback.save()
            Activity.objects.create(
                startup=idea.startup,
                user=request.user,
                activity_type='feedback_added',
                description=f'Mentor provided feedback on "{idea.title}".'
            )
            Notification.objects.create(
                recipient=idea.startup.founder,
                actor=request.user,
                startup=idea.startup,
                title="New Feedback Received",
                message=f"Mentor {request.user.get_full_name() or request.user.username} provided feedback on your idea: {idea.title}.",
                notification_type='feedback_received',
                link_url=reverse('incubator:idea_detail', args=[idea.id])
            )
            messages.success(request, "Feedback submitted successfully.")
            
    return redirect('incubator:idea_detail', idea_id=idea.id)

@login_required
@require_POST
@transaction.atomic
@transaction.atomic
def mark_under_review(request, idea_id):
    idea = get_object_or_404(Idea.objects.select_for_update(), id=idea_id)
    if request.user != idea.startup.mentor and request.user.role != 'admin':
        raise PermissionDenied("You do not have permission to change review status.")
        
    if request.method == 'POST' and idea.status == 'submitted':
        idea.status = 'under_review'
        idea.under_review_at = timezone.now()
        idea.save()
        Activity.objects.create(
            startup=idea.startup,
            user=request.user,
            activity_type='idea_under_review',
            description=f'Mentor marked the idea "{idea.title}" as Under Review.'
        )
        Notification.objects.create(
            recipient=idea.startup.founder,
            actor=request.user,
            startup=idea.startup,
            title="Idea Under Review",
            message=f'Your idea "{idea.title}" is now under review.',
            notification_type='idea_under_review',
            link_url=reverse('incubator:idea_detail', args=[idea.id])
        )
        messages.success(request, "Idea status changed to Under Review.")
        
    return redirect('incubator:idea_detail', idea_id=idea.id)

@login_required
def milestone_create(request, startup_id):
    startup = get_object_or_404(Startup, id=startup_id)
    
    if request.user != startup.mentor and request.user.role != 'admin':
        raise PermissionDenied("Only the assigned mentor or an admin can create milestones.")
        
    if request.method == 'POST':
        form = MilestoneForm(request.POST)
        if form.is_valid():
            milestone = form.save(commit=False)
            milestone.startup = startup
            milestone.save()
            Activity.objects.create(
                startup=startup,
                user=request.user,
                activity_type='milestone_created',
                description=f'Milestone "{milestone.title}" was created.'
            )
            Notification.objects.create(
                recipient=startup.founder,
                actor=request.user,
                startup=startup,
                title="New Milestone Created",
                message=f'A new milestone "{milestone.title}" has been created for your startup.',
                notification_type='milestone_created',
                link_url=reverse('incubator:startup_detail')
            )
            messages.success(request, "Milestone created successfully.")
            return redirect('incubator:startup_detail_id', startup_id=startup.id) if request.user != startup.founder else redirect('incubator:startup_detail')
    
    else:
        form = MilestoneForm()
    return render(request, 'incubator/milestone_form.html', {'form': form, 'startup': startup})

@login_required
def milestone_update(request, milestone_id):
    milestone = get_object_or_404(Milestone, id=milestone_id)
    startup = milestone.startup
    
    is_mentor_or_admin = (request.user == startup.mentor or request.user.role == 'admin')
    is_founder = (request.user == startup.founder)
    
    if not (is_mentor_or_admin or is_founder):
        raise PermissionDenied("You do not have permission to update this milestone.")
        
    if request.method == 'POST':
        old_status = milestone.status
        if is_mentor_or_admin:
            form = MilestoneForm(request.POST, instance=milestone)
        else:
            # Founder can only update status
            form = MilestoneForm(instance=milestone)
            new_status = request.POST.get('status')
            if new_status in dict(Milestone.STATUS_CHOICES):
                milestone.status = new_status
                milestone.save()
                if old_status != 'completed' and new_status == 'completed':
                    Activity.objects.create(
                        startup=startup, user=request.user, activity_type='milestone_completed',
                        description=f'Milestone "{milestone.title}" was completed.'
                    )
                    if startup.mentor:
                        Notification.objects.create(
                            recipient=startup.mentor,
                            actor=request.user,
                            startup=startup,
                            title="Milestone Completed",
                            message=f'Milestone "{milestone.title}" for {startup.name} was marked as completed.',
                            notification_type='milestone_completed',
                            link_url=reverse('incubator:startup_detail_id', args=[startup.id])
                        )
                elif old_status != new_status:
                    Activity.objects.create(
                        startup=startup, user=request.user, activity_type='milestone_updated',
                        description=f'Milestone "{milestone.title}" status changed to {dict(Milestone.STATUS_CHOICES).get(new_status, new_status)}.'
                    )
                messages.success(request, "Milestone status updated.")
                return redirect('incubator:startup_detail')
                
        if form.is_valid() and is_mentor_or_admin:
            milestone = form.save()
            if old_status != 'completed' and milestone.status == 'completed':
                Activity.objects.create(
                    startup=startup, user=request.user, activity_type='milestone_completed',
                    description=f'Milestone "{milestone.title}" was completed.'
                )
            else:
                Activity.objects.create(
                    startup=startup, user=request.user, activity_type='milestone_updated',
                    description=f'Milestone "{milestone.title}" was updated.'
                )
            messages.success(request, "Milestone updated successfully.")
            return redirect('incubator:startup_detail_id', startup_id=startup.id) if request.user != startup.founder else redirect('incubator:startup_detail')
            
    else:
        form = MilestoneForm(instance=milestone)
    if is_founder and not is_mentor_or_admin:
        # Founder can only see status dropdown
        for field_name in form.fields:
            if field_name != 'status':
                form.fields[field_name].disabled = True
                
    return render(request, 'incubator/milestone_form.html', {'form': form, 'startup': startup})

@login_required
@require_POST
def milestone_delete(request, milestone_id):
    milestone = get_object_or_404(Milestone, id=milestone_id)
    startup = milestone.startup
    
    if request.user != startup.mentor and request.user.role != 'admin':
        raise PermissionDenied("Only the assigned mentor or an admin can delete milestones.")
        
    if request.method == 'POST':
        milestone.delete()
        messages.success(request, "Milestone deleted successfully.")
        
    return redirect('incubator:startup_detail_id', startup_id=startup.id) if request.user != startup.founder else redirect('incubator:startup_detail')


from django.views.decorators.http import require_POST

@login_required
def notification_list(request):
    notifications = request.user.notifications.select_related('actor')
    notifications = Paginator(notifications, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/notification_list.html', {'notifications': notifications})

@login_required
@require_POST
def notification_mark_read(request, notification_id):
    notification = get_object_or_404(Notification, id=notification_id, recipient=request.user)
    notification.is_read = True
    notification.save()
    
    return redirect('incubator:notification_list')

@login_required
@require_POST
def notification_mark_all_read(request):
    request.user.notifications.filter(is_read=False).update(is_read=True)
    messages.success(request, "All notifications marked as read.")
    return redirect('incubator:notification_list')


@login_required
@require_POST
def startup_update_status(request, startup_id):
    startup = get_object_or_404(Startup, id=startup_id)
    
    if request.user != startup.mentor and request.user.role != 'admin':
        raise PermissionDenied("Only the assigned mentor or an admin can update the incubation status.")
        
    if request.method == 'POST':
        new_status = request.POST.get('incubation_status')
        if new_status in dict(Startup.INCUBATION_CHOICES):
            startup.incubation_status = new_status
            startup.save()
            messages.success(request, "Startup incubation status updated.")
            
    return redirect('incubator:startup_detail_id', startup_id=startup.id)


@login_required
def team_list(request, startup_id=None):
    if startup_id:
        startup = get_object_or_404(Startup, id=startup_id)
        is_founder = (request.user == startup.founder)
        is_mentor = (request.user == startup.mentor)
        is_admin = (request.user.role == 'admin')
        is_team = is_active_team_member(request.user, startup)
        if not (is_founder or is_mentor or is_admin or is_team):
            raise PermissionDenied("You do not have permission to view this startup's team.")
    else:
        startup = get_active_startup(request.user, request.session)
        if not startup:
            messages.info(request, "You must register a startup before managing a team.")
            return redirect('incubator:register_startup')
        
    team_members = startup.team_members.select_related("user").order_by('status', '-created_at')
    return render(request, 'incubator/team_list.html', {
        'startup': startup, 'team_members': team_members,
        'invite_url': request.session.pop('invite_url', None) if request.user == startup.founder else None
    })

@login_required
@transaction.atomic
def team_invite(request):
    startup = get_active_startup(request.user, request.session)
    if not startup or request.user != startup.founder:
        raise PermissionDenied("Only the founder can invite team members.")
        
    form = TeamMemberInviteForm(request.POST or None)
    if request.method == 'POST' and form.is_valid():
        from .workflows import issue_invitation
        return issue_invitation(request, startup, form)
    return render(request, 'incubator/team_invite.html', {'form': form})

@login_required
@require_POST
def team_remove(request, member_id):
    team_member = get_object_or_404(TeamMember, id=member_id)
    startup = team_member.startup
    if request.user != startup.founder:
        raise PermissionDenied("Only the founder can remove team members.")
        
    team_member.delete()
    Activity.objects.create(startup=startup, user=request.user, activity_type='team_member_removed', description=f'Team member was removed.')
    messages.success(request, "Team member removed.")
    return redirect('incubator:team_list')

@login_required
def document_list(request, startup_id=None):
    if startup_id:
        startup = get_object_or_404(Startup, id=startup_id)
        is_founder = (request.user == startup.founder)
        is_mentor = (request.user == startup.mentor)
        is_admin = (request.user.role == 'admin')
        is_team = is_active_team_member(request.user, startup)
        if not (is_founder or is_mentor or is_admin or is_team):
            raise PermissionDenied("You do not have permission to view this startup's documents.")
    else:
        startup = get_active_startup(request.user, request.session)
        if not startup:
            messages.info(request, "You must register a startup before managing documents.")
            return redirect('incubator:register_startup')
            
    category = request.GET.get('category')
    documents = startup.documents.all().order_by('-created_at')
    if category:
        documents = documents.filter(category=category)
        
    return render(request, 'incubator/document_list.html', {'startup': startup, 'documents': documents, 'current_category': category})

@login_required
@transaction.atomic
def document_upload(request):
    startup = get_active_startup(request.user, request.session)
    if not startup or request.user != startup.founder:
        raise PermissionDenied("Only the founder can upload documents.")
        
    if request.method == 'POST':
        form = DocumentForm(request.POST, request.FILES)
        if form.is_valid():
            document = form.save(commit=False)
            document.startup = startup
            document.uploaded_by = request.user
            document.save()
            Activity.objects.create(startup=startup, user=request.user, activity_type='document_uploaded', description=f'Document "{document.title}" was uploaded.')
            messages.success(request, "Document uploaded successfully.")
            return redirect('incubator:document_list')
    else:
        form = DocumentForm()
        
    return render(request, 'incubator/document_form.html', {'form': form})

@login_required
@require_POST
@transaction.atomic
def document_delete(request, document_id):
    document = get_object_or_404(Document, id=document_id)
    startup = document.startup
    if request.user != startup.founder:
        raise PermissionDenied("Only the founder can delete documents.")
        
    title = document.title
    document.delete()
    Activity.objects.create(startup=startup, user=request.user, activity_type='document_deleted', description=f'Document "{title}" was deleted.')
    messages.success(request, "Document deleted successfully.")
    return redirect('incubator:document_list')

@login_required
def team_member_edit(request, member_id):
    team_member = get_object_or_404(TeamMember, id=member_id)
    startup = team_member.startup
    if request.user != startup.founder:
        raise PermissionDenied("Only the founder can edit team members.")
        
    if request.method == 'POST':
        form = TeamMemberUpdateForm(request.POST, instance=team_member)
        if form.is_valid():
            form.save()
            Activity.objects.create(startup=startup, user=request.user, activity_type='team_member_updated', description=f"Team member position updated.")
            messages.success(request, "Team member updated successfully.")
            return redirect('incubator:team_list')
    else:
        form = TeamMemberUpdateForm(instance=team_member)
        
    return render(request, 'incubator/team_member_edit.html', {'form': form, 'team_member': team_member})

@login_required
@transaction.atomic
def document_edit(request, document_id):
    document = get_object_or_404(Document, id=document_id)
    startup = document.startup
    if request.user != startup.founder:
        raise PermissionDenied("Only the founder can edit documents.")
        
    if request.method == 'POST':
        form = DocumentForm(request.POST, request.FILES, instance=document)
        if form.is_valid():
            form.save()
            Activity.objects.create(startup=startup, user=request.user, activity_type='document_updated', description=f'Document "{document.title}" was updated.')
            messages.success(request, "Document updated successfully.")
            return redirect('incubator:document_list')
    else:
        form = DocumentForm(instance=document)
        form.fields['file'].required = False
        
    return render(request, 'incubator/document_edit.html', {'form': form, 'document': document})

from django.db.models import Q
from core.models import User
from .models import Evaluation
from .forms import EvaluationForm

@login_required
def startup_directory(request):
    startups = Startup.objects.all().order_by('-created_at')
    
    q = request.GET.get('q')
    category = request.GET.get('category')
    status = request.GET.get('status')
    
    if q:
        startups = startups.filter(
            Q(name__icontains=q) | 
            Q(tagline__icontains=q) | 
            Q(category__icontains=q)
        )
    if category:
        startups = startups.filter(category=category)
    if status:
        startups = startups.filter(incubation_status=status)
        
    startups = Paginator(startups, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/startup_directory.html', {
        'startups': startups,
        'q': q,
        'category': category,
        'status': status
    })

@login_required
def startup_public_profile(request, startup_id):
    startup = get_object_or_404(Startup, id=startup_id)
    jobs = startup.job_postings.filter(
        Q(application_deadline__isnull=True) | Q(application_deadline__gte=timezone.localdate()),
        status='published').order_by('-created_at')
    return render(request, 'incubator/startup_public_profile.html', {'startup': startup, 'jobs': jobs})

@login_required
def evaluation_list(request, startup_id):
    startup = get_object_or_404(Startup, id=startup_id)
    
    # Permissions
    is_founder = (request.user == startup.founder)
    is_assigned_mentor = (request.user == startup.mentor)
    is_admin = request.user.role == 'admin'
    is_active_team_member = startup.team_members.filter(user=request.user, status='active').exists()
    
    if not (is_founder or is_assigned_mentor or is_admin or is_active_team_member):
        raise PermissionDenied("You do not have permission to view this startup's evaluations.")
        
    evaluations = startup.evaluations.all().order_by('-updated_at')
    
    user_evaluation = None
    if is_assigned_mentor:
        user_evaluation = evaluations.filter(evaluator=request.user).first()
        
    from django.db.models import Avg
    avg_overall = evaluations.aggregate(Avg('overall_score'))['overall_score__avg']
    
    return render(request, 'incubator/evaluation_list.html', {
        'startup': startup,
        'evaluations': evaluations,
        'user_evaluation': user_evaluation,
        'avg_overall': avg_overall,
        'is_founder': is_founder,
        'is_assigned_mentor': is_assigned_mentor,
    })

@login_required
@transaction.atomic
def evaluation_create(request, startup_id):
    startup = get_object_or_404(Startup, id=startup_id)
    
    # Permissions
    if request.user != startup.mentor and request.user.role != 'admin':
        raise PermissionDenied("Only the assigned mentor or an admin can evaluate this startup.")
        
    Startup.objects.select_for_update().get(pk=startup.pk)
    if Evaluation.objects.filter(startup=startup, evaluator=request.user).exists():
        messages.error(request, "You have already evaluated this startup. You can edit your existing evaluation.")
        return redirect('incubator:evaluation_list', startup_id=startup.id)
        
    if request.method == 'POST':
        form = EvaluationForm(request.POST)
        if form.is_valid():
            evaluation = form.save(commit=False)
            evaluation.startup = startup
            evaluation.evaluator = request.user
            evaluation.save()
            
            Activity.objects.create(
                startup=startup, 
                user=request.user, 
                activity_type='evaluation_created', 
                description=f'Evaluation submitted with overall score: {evaluation.overall_score:.1f}'
            )
            
            Notification.objects.create(
                recipient=startup.founder,
                actor=request.user,
                startup=startup,
                title='New Startup Evaluation',
                message=f'Your startup has received a new evaluation from {request.user.get_full_name() or request.user.username}.',
                notification_type='evaluation_received',
                link_url=reverse('incubator:evaluation_list', args=[startup.id])
            )
            
            messages.success(request, "Evaluation submitted successfully.")
            return redirect('incubator:evaluation_list', startup_id=startup.id)
    else:
        form = EvaluationForm()
        
    return render(request, 'incubator/evaluation_form.html', {'form': form, 'startup': startup})

@login_required
def evaluation_edit(request, evaluation_id):
    evaluation = get_object_or_404(Evaluation, id=evaluation_id)
    startup = evaluation.startup
    
    if request.user.role != 'admin' and (request.user != evaluation.evaluator or request.user != startup.mentor):
        raise PermissionDenied("You can only edit your own evaluations.")
        
    if request.method == 'POST':
        form = EvaluationForm(request.POST, instance=evaluation)
        if form.is_valid():
            evaluation = form.save()
            
            Activity.objects.create(
                startup=startup, 
                user=request.user, 
                activity_type='evaluation_updated', 
                description=f'Evaluation updated. New overall score: {evaluation.overall_score:.1f}'
            )
            
            messages.success(request, "Evaluation updated successfully.")
            return redirect('incubator:evaluation_list', startup_id=startup.id)
    else:
        form = EvaluationForm(instance=evaluation)
        
    return render(request, 'incubator/evaluation_form.html', {'form': form, 'startup': startup, 'evaluation': evaluation})

from django.db.models import Q
from core.models import User
from django.utils import timezone
from .models import Event, EventParticipation, CollaborationRequest
from .forms import EventForm, CollaborationRequestForm

# ----------------- EVENTS MODULE -----------------

@login_required
def event_list(request):
    now = timezone.now()
    query = request.GET.get('q', '')
    status_filter = request.GET.get('status', 'upcoming')
    
    events = Event.objects.all().order_by('start_datetime')
    
    if status_filter:
        events = events.filter(status=status_filter)
        
    if status_filter == 'upcoming':
        events = events.filter(start_datetime__gt=now)
    if query:
        events = events.filter(Q(title__icontains=query) | Q(description__icontains=query))
        
    registered_event_ids = []
    if request.user.is_authenticated:
        registered_event_ids = EventParticipation.objects.filter(participant=request.user, status='registered').values_list('event_id', flat=True)
        
    events = Paginator(events, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/event_list.html', {
        'events': events,
        'registered_event_ids': registered_event_ids,
        'query': query,
        'status_filter': status_filter,
    })

@login_required
def event_detail(request, event_id):
    event = get_object_or_404(Event, id=event_id)
    participation = EventParticipation.objects.filter(event=event, participant=request.user).first()
    
    # Check if full
    current_participants = event.participations.filter(status='registered').count()
    is_full = event.capacity is not None and current_participants >= event.capacity
    
    return render(request, 'incubator/event_detail.html', {
        'event': event,
        'participation': participation,
        'is_full': is_full,
        'current_participants': current_participants
    })

@login_required
def event_create(request):
    if request.user.role not in ['admin', 'mentor']:
        raise PermissionDenied
        
    if request.method == 'POST':
        form = EventForm(request.POST)
        if form.is_valid():
            event = form.save(commit=False)
            event.organizer = request.user
            event.save()
            messages.success(request, 'Event created successfully!')
            return redirect('incubator:event_list')
    else:
        form = EventForm()
        
    return render(request, 'incubator/event_form.html', {'form': form, 'title': 'Create Event'})

@login_required
def event_edit(request, event_id):
    event = get_object_or_404(Event, id=event_id)
    if request.user.role != 'admin' and event.organizer != request.user:
        raise PermissionDenied
        
    if request.method == 'POST':
        form = EventForm(request.POST, instance=event)
        if form.is_valid():
            form.save()
            messages.success(request, 'Event updated successfully!')
            return redirect('incubator:event_detail', event_id=event.id)
    else:
        form = EventForm(instance=event)
        
    return render(request, 'incubator/event_form.html', {'form': form, 'title': 'Edit Event'})

@login_required
@require_POST
@transaction.atomic
def event_cancel(request, event_id):
    event = get_object_or_404(Event, id=event_id)
    if request.user.role != 'admin' and event.organizer != request.user:
        raise PermissionDenied
        
    if request.method == 'POST' and event.status != 'cancelled':
        event.status = 'cancelled'
        event.save()
        
        # Notify participants
        for p in event.participations.filter(status='registered'):
            Notification.objects.create(
                recipient=p.participant,
                title=f"Event Cancelled: {event.title}",
                message=f"The event {event.title} has been cancelled.",
                notification_type='event_cancelled_notify'
            )
            
        messages.success(request, 'Event cancelled successfully!')
        return redirect('incubator:event_detail', event_id=event.id)
    return redirect('incubator:event_detail', event_id=event.id)

@login_required
@require_POST
@transaction.atomic
def event_register(request, event_id):
    event = get_object_or_404(Event.objects.select_for_update(), id=event_id)
    
    if event.status != 'upcoming' or event.start_datetime <= timezone.now():
        messages.error(request, 'You can only register for upcoming events.')
        return redirect('incubator:event_detail', event_id=event.id)
        
    current_participants = event.participations.filter(status='registered').count()
    if event.capacity is not None and current_participants >= event.capacity:
        messages.error(request, 'This event is already full.')
        return redirect('incubator:event_detail', event_id=event.id)
        
    participation, created = EventParticipation.objects.get_or_create(
        event=event,
        participant=request.user,
        defaults={'status': 'registered'}
    )
    
    if not created:
        if participation.status == 'cancelled':
            participation.status = 'registered'
            participation.save()
            messages.success(request, 'Re-registered for event.')
        else:
            messages.info(request, 'You are already registered for this event.')
    else:
        Notification.objects.create(
            recipient=request.user,
            title="Event Registration Successful",
            message=f"You have registered for {event.title}.",
            notification_type='event_registered',
            link_url=f"/incubator/events/{event.id}/"
        )
        messages.success(request, 'Successfully registered for event!')
        
    return redirect('incubator:event_detail', event_id=event.id)

@login_required
@require_POST
def event_unregister(request, event_id):
    event = get_object_or_404(Event, id=event_id)
    participation = get_object_or_404(EventParticipation, event=event, participant=request.user)
    
    if request.method == 'POST' and participation.status == 'registered':
        participation.status = 'cancelled'
        participation.save()
        messages.success(request, 'Your registration has been cancelled.')
        
    return redirect('incubator:event_detail', event_id=event.id)

@login_required
def event_participants(request, event_id):
    event = get_object_or_404(Event, id=event_id)
    if request.user.role != 'admin' and event.organizer != request.user:
        raise PermissionDenied
        
    participants = event.participations.all().order_by('-registered_at')
    return render(request, 'incubator/event_participants.html', {'event': event, 'participants': participants})

@login_required
@require_POST
def event_mark_attendance(request, event_id, participation_id):
    event = get_object_or_404(Event, id=event_id)
    if request.user.role != 'admin' and event.organizer != request.user:
        raise PermissionDenied
        
    participation = get_object_or_404(EventParticipation, id=participation_id, event=event)
    if request.method == 'POST' and participation.status == 'registered' and event.status != 'cancelled':
        participation.status = 'attended'
        participation.attended_at = timezone.now()
        participation.save()
        messages.success(request, 'Attendance marked successfully.')
        
    return redirect('incubator:event_participants', event_id=event.id)


# ----------------- COLLABORATION MODULE -----------------

@login_required
def collaboration_directory(request):
    query = request.GET.get('q', '')
    users = User.objects.filter(is_active=True).exclude(id=request.user.id).order_by('username')
    
    if query:
        users = users.filter(Q(username__icontains=query) | Q(first_name__icontains=query) | Q(last_name__icontains=query))
        
    users = Paginator(users, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/collaboration_directory.html', {'users': users, 'query': query})

@login_required
@transaction.atomic
def collaboration_request_create(request, recipient_id):
    recipient = get_object_or_404(User.objects.select_for_update(), id=recipient_id, is_active=True)
    if recipient == request.user:
        messages.error(request, "You cannot send a collaboration request to yourself.")
        return redirect('incubator:collaboration_directory')
        
    requester_startup = get_active_startup(request.user, request.session)
    recipient_startup = get_active_startup(recipient)
        
    # Check duplicate
    existing = CollaborationRequest.objects.filter(requester=request.user, recipient=recipient, status='pending').exists()
    if existing:
        messages.warning(request, "You already have a pending request with this user.")
        return redirect('incubator:collaboration_directory')

    if request.method == 'POST':
        form = CollaborationRequestForm(request.POST)
        if form.is_valid():
            collab = form.save(commit=False)
            collab.requester = request.user
            collab.recipient = recipient
            collab.requester_startup = requester_startup
            collab.recipient_startup = recipient_startup
            collab.save()
            
            Notification.objects.create(
                recipient=recipient,
                actor=request.user,
                title="New Collaboration Request",
                message=f"You received a collaboration request from {request.user.get_full_name() or request.user.username}.",
                notification_type='collaboration_received',
                link_url=reverse('incubator:collaboration_detail', args=[collab.id])
            )
            messages.success(request, 'Collaboration request sent successfully.')
            return redirect('incubator:collaboration_list')
    else:
        form = CollaborationRequestForm()
        
    return render(request, 'incubator/collaboration_form.html', {'form': form, 'recipient': recipient})

@login_required
def collaboration_list(request):
    sent_requests = CollaborationRequest.objects.filter(requester=request.user).order_by('-created_at')
    received_requests = CollaborationRequest.objects.filter(recipient=request.user).order_by('-created_at')
    return render(request, 'incubator/collaboration_list.html', {
        'sent_requests': sent_requests,
        'received_requests': received_requests
    })

@login_required
def messages_list(request):
    from django.db.models import Q
    # Get all accepted collaborations for this user
    active_collabs = CollaborationRequest.objects.filter(
        Q(requester=request.user) | Q(recipient=request.user),
        status='accepted'
    ).order_by('-updated_at')
    
    active_collabs = active_collabs.select_related('requester','recipient').annotate(
        unread_count=Count('messages', filter=Q(messages__is_read=False))
        - Count('messages', filter=Q(messages__is_read=False, messages__sender=request.user)))
    active_collabs = Paginator(active_collabs, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/messages_list.html', {'active_collabs': active_collabs})

@login_required
@transaction.atomic
def collaboration_detail(request, request_id):
    collab = get_object_or_404(CollaborationRequest, id=request_id)
    if request.user not in [collab.requester, collab.recipient]:
        raise PermissionDenied
        
    if request.method == 'POST' and collab.status == 'accepted':
        content = request.POST.get('content', '').strip()
        if content and len(content) <= 4000:
            DirectMessage.objects.create(
                collaboration=collab,
                sender=request.user,
                content=content
            )
            
            collab.save(update_fields=['updated_at'])
            # Send notification
            recipient = collab.recipient if request.user == collab.requester else collab.requester
            Notification.objects.create(
                recipient=recipient,
                actor=request.user,
                title="New Direct Message",
                message=f"{request.user.username} sent you a message.",
                notification_type='direct_message',
                link_url=reverse('incubator:collaboration_detail', args=[collab.id])
            )
            
            return redirect('incubator:collaboration_detail', request_id=collab.id)
            
    if collab.status != 'accepted':
        return render(request, 'incubator/collaboration_detail.html', {'collab': collab})
    pages = Paginator(collab.messages.select_related('sender'), 50)
    page = pages.get_page(request.GET.get('page', pages.num_pages))
    unread = [msg.pk for msg in page if not msg.is_read and msg.sender_id != request.user.pk]
    if unread:
        collab.messages.filter(pk__in=unread).update(is_read=True)
    if request.GET.get('fragment') == 'chat':
        return render(request, 'incubator/_chat.html', {'page': page})
    return render(request, 'incubator/collaboration_detail.html', {'collab': collab, 'chat_messages': page})

@login_required
@require_POST
@transaction.atomic
def collaboration_accept(request, request_id):
    collab = get_object_or_404(CollaborationRequest.objects.select_for_update(), id=request_id)
    if request.user != collab.recipient:
        raise PermissionDenied
        
    if request.method == 'POST' and collab.status == 'pending':
        collab.status = 'accepted'
        collab.responded_at = timezone.now()
        collab.save()
        
        Notification.objects.create(
            recipient=collab.requester,
            actor=request.user,
            title="Collaboration Request Accepted",
            message=f"{request.user.username} accepted your request.",
            notification_type='collaboration_accepted',
            link_url=reverse('incubator:collaboration_detail', args=[collab.id])
        )
        messages.success(request, 'Request accepted.')
    return redirect('incubator:collaboration_detail', request_id=collab.id)

@login_required
@require_POST
@transaction.atomic
def collaboration_reject(request, request_id):
    collab = get_object_or_404(CollaborationRequest.objects.select_for_update(), id=request_id)
    if request.user != collab.recipient:
        raise PermissionDenied
        
    if request.method == 'POST' and collab.status == 'pending':
        collab.status = 'rejected'
        collab.responded_at = timezone.now()
        collab.save()
        
        Notification.objects.create(
            recipient=collab.requester,
            actor=request.user,
            title="Collaboration Request Rejected",
            message=f"{request.user.username} declined your request.",
            notification_type='collaboration_rejected',
            link_url=reverse('incubator:collaboration_detail', args=[collab.id])
        )
        messages.success(request, 'Request rejected.')
    return redirect('incubator:collaboration_detail', request_id=collab.id)

@login_required
@require_POST
@transaction.atomic
def collaboration_cancel(request, request_id):
    collab = get_object_or_404(CollaborationRequest.objects.select_for_update(), id=request_id)
    if request.user != collab.requester:
        raise PermissionDenied
        
    if request.method == 'POST' and collab.status == 'pending':
        collab.status = 'cancelled'
        collab.save()
        messages.success(request, 'Request cancelled.')
    return redirect('incubator:collaboration_detail', request_id=collab.id)


from .models import InvestorProfile, FundingRound, FundingApplication, InvestorMeeting, JobPosting, JobApplication, Interview
from .forms import InvestorProfileForm, FundingRoundForm, FundingApplicationForm, InvestorMeetingForm, JobPostingForm, JobApplicationForm, InterviewForm
from django.db.models import Sum

# ----------------- INVESTOR PROFILES -----------------

@login_required
def investor_profile_edit(request):
    if request.user.role != 'investor':
        raise PermissionDenied

    profile = InvestorProfile.objects.filter(user=request.user).first() or InvestorProfile(user=request.user)
    if request.method == 'POST':
        form = InvestorProfileForm(request.POST, instance=profile)
        if form.is_valid():
            form.save()
            messages.success(request, 'Investor profile updated successfully.')
            return redirect('incubator:investor_profile_detail', user_id=request.user.id)
    else:
        form = InvestorProfileForm(instance=profile)
    return render(request, 'incubator/investor_profile_form.html', {'form': form})

@login_required
def investor_profile_detail(request, user_id):
    investor_user = get_object_or_404(User, id=user_id, role='investor')
    profile = InvestorProfile.objects.filter(user=investor_user).first()
    if not profile:
        messages.info(request, 'This investor has not published a profile yet.')
        return redirect('incubator:investor_directory')
    return render(request, 'incubator/investor_profile_detail.html', {'profile': profile})

@login_required
def investor_directory(request):
    query = request.GET.get('q', '')
    investor_type = request.GET.get('investor_type', '')
    
    profiles = InvestorProfile.objects.select_related('user').all().order_by('-created_at')
    
    if query:
        profiles = profiles.filter(
            Q(user__first_name__icontains=query) |
            Q(user__last_name__icontains=query) |
            Q(organization_name__icontains=query) |
            Q(investment_focus__icontains=query)
        )
    if investor_type:
        profiles = profiles.filter(investor_type=investor_type)
        
    profiles = Paginator(profiles, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/investor_directory.html', {'profiles': profiles, 'query': query, 'investor_type': investor_type})


# ----------------- FUNDING ROUNDS -----------------

@login_required
def funding_round_list(request):
    if request.user.role == 'founder':
        startup = owned_startup(request.user)
        if not startup:
            messages.warning(request, 'Register a startup first.')
            return redirect('incubator:register_startup')
        rounds = FundingRound.objects.filter(startup=startup).order_by('-created_at')
        is_founder = True
    elif request.user.role == 'mentor':
        rounds = FundingRound.objects.filter(startup__mentor=request.user).select_related('startup')
        is_founder = False
    elif request.user.role in ('admin', 'investor'):
        rounds = FundingRound.objects.filter(status='open', opening_date__lte=timezone.localdate(), closing_date__gte=timezone.localdate()).select_related('startup').order_by('-created_at')
        is_founder = False
        
    else:
        raise PermissionDenied
    return render(request, 'incubator/funding_round_list.html', {'rounds': rounds, 'is_founder': is_founder})

@login_required
def funding_round_detail(request, round_id):
    funding_round = get_object_or_404(FundingRound, id=round_id)
    startup = funding_round.startup
    
    is_owner = (request.user.role == 'founder' and startup.founder == request.user)
    can_invest = request.user.role == 'investor' and (
        funding_round.status == 'open' or funding_round.applications.filter(investor=request.user).exists())
    if not (is_owner or request.user.role == 'admin' or can_invest or request.user == startup.mentor):
        raise PermissionDenied

    applications = []
    has_applied = False
    my_application = None
    
    if is_owner or request.user.role == 'admin':
        applications = funding_round.applications.all().order_by('-created_at')
    elif request.user.role == 'investor':
        my_application = funding_round.applications.filter(investor=request.user).first()
        if my_application:
            has_applied = True
            
    return render(request, 'incubator/funding_round_detail.html', {
        'round': funding_round,
        'decks': startup.documents.filter(category='pitch_deck', share_with_investors=True)
                 if request.user.role == 'investor' and funding_round.status == 'open' else [],
        'applications': applications,
        'is_owner': is_owner,
        'has_applied': has_applied,
        'my_application': my_application
    })

@login_required
def funding_round_create(request):
    if request.user.role != 'founder':
        raise PermissionDenied
    startup = owned_startup(request.user)
    if not startup or startup.founder != request.user:
        raise PermissionDenied
        
    if request.method == 'POST':
        form = FundingRoundForm(request.POST)
        if form.is_valid():
            rnd = form.save(commit=False)
            rnd.startup = startup
            rnd.save()
            Activity.objects.create(startup=startup, user=request.user, activity_type='funding_round_created', description=f"Funding round {rnd.round_name} created.")
            messages.success(request, 'Funding round created.')
            return redirect('incubator:funding_round_list')
    else:
        form = FundingRoundForm()
    return render(request, 'incubator/funding_round_form.html', {'form': form, 'title': 'Create Funding Round'})

@login_required
def funding_round_edit(request, round_id):
    funding_round = get_object_or_404(FundingRound, id=round_id)
    if request.user.role != 'founder' or funding_round.startup.founder != request.user:
        raise PermissionDenied
        
    old_status = funding_round.status
    if request.method == 'POST':
        form = FundingRoundForm(request.POST, instance=funding_round)
        if form.is_valid():
            rnd = form.save()
            if old_status != rnd.status:
                if rnd.status == 'open':
                    Activity.objects.create(startup=rnd.startup, user=request.user, activity_type='funding_round_opened', description=f"Funding round {rnd.round_name} opened.")
                elif rnd.status == 'closed':
                    Activity.objects.create(startup=rnd.startup, user=request.user, activity_type='funding_round_closed', description=f"Funding round {rnd.round_name} closed.")
            messages.success(request, 'Funding round updated.')
            return redirect('incubator:funding_round_detail', round_id=rnd.id)
    else:
        form = FundingRoundForm(instance=funding_round)
    return render(request, 'incubator/funding_round_form.html', {'form': form, 'title': 'Edit Funding Round'})

# ----------------- FUNDING APPLICATIONS -----------------

@login_required
@transaction.atomic
def funding_application_create(request, round_id):
    if request.user.role != 'investor':
        raise PermissionDenied
        
    funding_round = get_object_or_404(FundingRound.objects.select_for_update(), id=round_id)
    if funding_round.status != 'open' or not funding_round.opening_date <= timezone.localdate() <= funding_round.closing_date:
        messages.error(request, "This funding round is not open for applications.")
        return redirect('incubator:funding_round_detail', round_id=funding_round.id)
        
    if FundingApplication.objects.filter(funding_round=funding_round, investor=request.user).exists():
        messages.warning(request, "You have already applied to this round.")
        return redirect('incubator:funding_round_detail', round_id=funding_round.id)

    if request.method == 'POST':
        form = FundingApplicationForm(request.POST, minimum=funding_round.minimum_amount)
        if form.is_valid():
            app = form.save(commit=False)
            app.funding_round = funding_round
            app.investor = request.user
            app.save()
            
            Activity.objects.create(startup=funding_round.startup, user=request.user, activity_type='funding_application_submitted', description=f"Funding application submitted by {request.user.username}.")
            Notification.objects.create(
                recipient=funding_round.startup.founder,
                actor=request.user,
                startup=funding_round.startup,
                title="New Funding Application",
                message=f"{request.user.username} submitted a funding application for {funding_round.round_name}.",
                notification_type='funding_application_received',
                link_url=reverse('incubator:funding_application_detail', args=[app.id])
            )
            messages.success(request, 'Application submitted successfully.')
            return redirect('incubator:funding_round_detail', round_id=funding_round.id)
    else:
        form = FundingApplicationForm(minimum=funding_round.minimum_amount)
    return render(request, 'incubator/funding_application_form.html', {'form': form, 'round': funding_round})


@login_required
def funding_application_list(request):
    if request.user.role == 'founder':
        startup = owned_startup(request.user)
        if not startup:
            messages.info(request, 'Register your own startup first.')
            return redirect('incubator:register_startup')
        applications = FundingApplication.objects.filter(funding_round__startup=startup).order_by('-created_at')
    elif request.user.role == 'investor':
        applications = FundingApplication.objects.filter(investor=request.user).order_by('-created_at')
    else:
        raise PermissionDenied
        
    return render(request, 'incubator/funding_application_list.html', {'applications': applications})

@login_required
@transaction.atomic
def funding_application_detail(request, app_id):
    app = get_object_or_404(FundingApplication.objects.select_for_update(), id=app_id)
    app.funding_round = FundingRound.objects.select_for_update().get(pk=app.funding_round_id)
    is_owner = (request.user.role == 'founder' and app.funding_round.startup.founder == request.user)
    is_investor = (request.user == app.investor)
    
    if not (is_owner or is_investor or request.user.role == 'admin'):
        raise PermissionDenied
        
    meetings = app.meetings.all().order_by('-scheduled_at')
    
    if request.method == 'POST' and is_owner:
        new_status = request.POST.get('status')
        old_status = app.status
        if old_status != 'withdrawn' and new_status in ('accepted', 'reviewing', 'rejected') and new_status != old_status:
            app.status = new_status
            app.responded_at = timezone.now()
            app.save()
            
            total_raised = app.funding_round.applications.filter(status='accepted').aggregate(t=Sum('requested_amount'))['t'] or 0
            app.funding_round.raised_amount = total_raised
            app.funding_round.save()
            
            # Record activity and notify
            Activity.objects.create(startup=app.funding_round.startup, user=request.user, activity_type='funding_application_status_changed', description=f"Application status changed to {new_status}.")
            
            notif_type_map = {
                'reviewing': 'funding_application_reviewing',
                'accepted': 'funding_application_accepted',
                'rejected': 'funding_application_rejected',
            }
            Notification.objects.create(
                recipient=app.investor,
                actor=request.user,
                startup=app.funding_round.startup,
                title=f"Funding Application {new_status.title()}",
                message=f"Your application for {app.funding_round.round_name} is now {new_status}.",
                notification_type=notif_type_map.get(new_status, 'funding_application_received'),
                link_url=reverse('incubator:funding_application_detail', args=[app.id])
            )
            messages.success(request, f"Status updated to {new_status}.")
            return redirect('incubator:funding_application_detail', app_id=app.id)
            
    return render(request, 'incubator/funding_application_detail.html', {'app': app, 'meetings': meetings, 'is_owner': is_owner, 'is_investor': is_investor})

@login_required
@require_POST
@transaction.atomic
def funding_application_withdraw(request, app_id):
    app = get_object_or_404(FundingApplication.objects.select_for_update(), id=app_id)
    app.funding_round = FundingRound.objects.select_for_update().get(pk=app.funding_round_id)
    if request.user != app.investor:
        raise PermissionDenied
    if request.method == 'POST':
        old_status = app.status
        if old_status != 'withdrawn':
            app.status = 'withdrawn'
            app.save()
            
            if old_status == 'accepted':
                total_raised = app.funding_round.applications.filter(status='accepted').aggregate(t=Sum('requested_amount'))['t'] or 0
                app.funding_round.raised_amount = total_raised
                app.funding_round.save()
                
            messages.success(request, "Application withdrawn.")
    return redirect('incubator:funding_application_detail', app_id=app.id)


# ----------------- INVESTOR MEETINGS -----------------

@login_required
@transaction.atomic
def investor_meeting_create(request, app_id):
    app = get_object_or_404(FundingApplication, id=app_id)
    if request.user.role != 'founder' or app.funding_round.startup.founder != request.user:
        raise PermissionDenied
        
    if app.status in ('withdrawn', 'rejected'):
        raise PermissionDenied
    if request.method == 'POST':
        form = InvestorMeetingForm(request.POST)
        if form.is_valid():
            meeting = form.save(commit=False)
            meeting.funding_application = app
            meeting.organizer = request.user
            meeting.save()
            
            Activity.objects.create(startup=app.funding_round.startup, user=request.user, activity_type='investor_meeting_scheduled', description=f"Meeting scheduled with {app.investor.username}.")
            Notification.objects.create(
                recipient=app.investor,
                actor=request.user,
                startup=app.funding_round.startup,
                title="Funding Meeting Scheduled",
                message=f"A meeting has been scheduled regarding your application for {app.funding_round.startup.name}.",
                notification_type='funding_meeting_scheduled',
                link_url=reverse('incubator:investor_meeting_detail', args=[meeting.id])
            )
            messages.success(request, 'Meeting scheduled successfully.')
            return redirect('incubator:funding_application_detail', app_id=app.id)
    else:
        form = InvestorMeetingForm()
    return render(request, 'incubator/investor_meeting_form.html', {'form': form, 'app': app})

@login_required
def investor_meeting_detail(request, meeting_id):
    meeting = get_object_or_404(InvestorMeeting, id=meeting_id)
    is_owner = (request.user.role == 'founder' and meeting.funding_application.funding_round.startup.founder == request.user)
    is_investor = (request.user == meeting.funding_application.investor)
    
    if not (is_owner or is_investor or request.user.role == 'admin'):
        raise PermissionDenied
        
    if request.method == 'POST' and is_owner:
        action = request.POST.get('action')
        if action in ['completed', 'cancelled'] and meeting.status == 'scheduled':
            meeting.status = action
            meeting.save()
            if action == 'cancelled':
                Notification.objects.create(
                    recipient=meeting.funding_application.investor,
                    actor=request.user,
                    startup=meeting.funding_application.funding_round.startup,
                    title="Meeting Cancelled",
                    message=f"Your meeting for {meeting.funding_application.funding_round.startup.name} was cancelled.",
                    notification_type='funding_meeting_cancelled',
                    link_url=reverse('incubator:investor_meeting_detail', args=[meeting.id])
                )
            messages.success(request, f"Meeting marked as {action}.")
        return redirect('incubator:investor_meeting_detail', meeting_id=meeting.id)

    return render(request, 'incubator/investor_meeting_detail.html', {'meeting': meeting, 'is_owner': is_owner, 'is_investor': is_investor})


# ----------------- HIRING & JOB POSTINGS -----------------

@login_required
def job_posting_list(request):
    if request.user.role == 'founder':
        startup = owned_startup(request.user)
        if not startup:
            messages.info(request, 'Register your own startup first.')
            return redirect('incubator:register_startup')
        jobs = JobPosting.objects.filter(startup=startup).order_by('-created_at')
        is_founder = True
    else:
        # Public directory
        return redirect('incubator:job_directory')
        
    jobs = Paginator(jobs, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/job_posting_list.html', {'jobs': jobs, 'is_founder': is_founder})

@login_required
def job_directory(request):
    query = request.GET.get('q', '')
    emp_type = request.GET.get('employment_type', '')
    exp_level = request.GET.get('experience_level', '')
    
    jobs = JobPosting.objects.filter(Q(application_deadline__isnull=True) | Q(application_deadline__gte=timezone.localdate()), status='published').select_related('startup').order_by('-created_at')
    
    if query:
        jobs = jobs.filter(Q(title__icontains=query) | Q(description__icontains=query) | Q(startup__name__icontains=query))
    if emp_type:
        jobs = jobs.filter(employment_type=emp_type)
    if exp_level:
        jobs = jobs.filter(experience_level=exp_level)
        
    jobs = Paginator(jobs, 24).get_page(request.GET.get('page'))
    return render(request, 'incubator/job_directory.html', {'jobs': jobs, 'query': query, 'emp_type': emp_type, 'exp_level': exp_level})

@login_required
def job_posting_detail(request, job_id):
    job = get_object_or_404(JobPosting, id=job_id)
    startup = job.startup
    
    is_owner = (request.user.role == 'founder' and startup.founder == request.user)
    if job.status != 'published' and not (
        is_owner or request.user.role == 'admin' or request.user == startup.mentor
        or job.applications.filter(applicant=request.user).exists()
    ):
        raise PermissionDenied

    applications = []
    my_application = None
    if is_owner or request.user.role == 'admin':
        applications = job.applications.all().order_by('-applied_at')
    elif request.user.role == 'applicant':
        my_application = job.applications.filter(applicant=request.user).first()
        
    return render(request, 'incubator/job_posting_detail.html', {
        'job': job, 'applications': applications, 'is_owner': is_owner, 'my_application': my_application
    })

@login_required
def job_posting_create(request):
    if request.user.role != 'founder':
        raise PermissionDenied
    startup = owned_startup(request.user)
    if not startup:
        messages.info(request, 'Register your own startup first.')
        return redirect('incubator:register_startup')
    
    if request.method == 'POST':
        form = JobPostingForm(request.POST)
        if form.is_valid():
            job = form.save(commit=False)
            job.startup = startup
            job.created_by = request.user
            job.save()
            Activity.objects.create(startup=startup, user=request.user, activity_type='job_posting_created', description=f"Job posting {job.title} created.")
            messages.success(request, 'Job posting created.')
            return redirect('incubator:job_posting_list')
    else:
        form = JobPostingForm()
    return render(request, 'incubator/job_posting_form.html', {'form': form, 'title': 'Create Job Posting'})

@login_required
def job_posting_edit(request, job_id):
    job = get_object_or_404(JobPosting, id=job_id)
    if request.user.role != 'founder' or job.startup.founder != request.user:
        raise PermissionDenied
        
    old_status = job.status
    if request.method == 'POST':
        form = JobPostingForm(request.POST, instance=job)
        if form.is_valid():
            j = form.save()
            if old_status != j.status:
                if j.status == 'published':
                    Activity.objects.create(startup=j.startup, user=request.user, activity_type='job_published', description=f"Job {j.title} published.")
                elif j.status == 'closed':
                    Activity.objects.create(startup=j.startup, user=request.user, activity_type='job_closed', description=f"Job {j.title} closed.")
            messages.success(request, 'Job posting updated.')
            return redirect('incubator:job_posting_detail', job_id=j.id)
    else:
        form = JobPostingForm(instance=job)
    return render(request, 'incubator/job_posting_form.html', {'form': form, 'title': 'Edit Job Posting'})


# ----------------- JOB APPLICATIONS -----------------

@login_required
@transaction.atomic
def job_application_create(request, job_id):
    if request.user.role != 'applicant':
        messages.error(request, "Only applicants can apply for jobs.")
        return redirect('incubator:job_posting_detail', job_id=job_id)
        
    job = get_object_or_404(JobPosting.objects.select_for_update(), id=job_id)
    if job.status != 'published' or (job.application_deadline and job.application_deadline < timezone.localdate()):
        messages.error(request, "This job is not accepting applications.")
        return redirect('incubator:job_posting_detail', job_id=job.id)
        
    if JobApplication.objects.filter(job=job, applicant=request.user).exists():
        messages.warning(request, "You have already applied for this job.")
        return redirect('incubator:job_posting_detail', job_id=job.id)

    if request.method == 'POST':
        form = JobApplicationForm(request.POST, request.FILES)
        if form.is_valid():
            app = form.save(commit=False)
            app.job = job
            app.applicant = request.user
            app.save()
            
            Activity.objects.create(startup=job.startup, user=request.user, activity_type='job_application_submitted', description=f"Job application submitted by {request.user.username}.")
            Notification.objects.create(
                recipient=job.startup.founder,
                actor=request.user,
                startup=job.startup,
                title="New Job Application",
                message=f"{request.user.username} applied for {job.title}.",
                notification_type='job_application_received',
                link_url=reverse('incubator:job_application_detail', args=[app.id])
            )
            messages.success(request, 'Application submitted successfully.')
            return redirect('incubator:job_application_list')
    else:
        form = JobApplicationForm()
    return render(request, 'incubator/job_application_form.html', {'form': form, 'job': job})


@login_required
def job_application_list(request):
    if request.user.role == 'founder':
        startup = owned_startup(request.user)
        if not startup:
            messages.info(request, 'Register your own startup first.')
            return redirect('incubator:register_startup')
        applications = JobApplication.objects.filter(job__startup=startup).order_by('-applied_at')
    elif request.user.role == 'applicant':
        applications = JobApplication.objects.filter(applicant=request.user).order_by('-applied_at')
    else:
        raise PermissionDenied
        
    return render(request, 'incubator/job_application_list.html', {'applications': applications})

@login_required
@transaction.atomic
def job_application_detail(request, app_id):
    app = get_object_or_404(JobApplication.objects.select_for_update(), id=app_id)
    is_owner = (request.user.role == 'founder' and app.job.startup.founder == request.user)
    is_applicant = (request.user == app.applicant)
    
    if not (is_owner or is_applicant or request.user.role == 'admin'):
        raise PermissionDenied
        
    interviews = app.interviews.all().order_by('-scheduled_at')
    
    if request.method == 'POST' and is_applicant and request.POST.get('status') == 'withdrawn':
        if app.status not in ('withdrawn', 'hired', 'rejected'):
            app.status = 'withdrawn'
            app.save(update_fields=['status'])
            interviews.filter(status='scheduled').update(status='cancelled')
            Notification.objects.create(recipient=app.job.startup.founder, actor=request.user,
                startup=app.job.startup, title='Application withdrawn', message=app.job.title,
                notification_type='job_application_status_changed', link_url=request.path)
        return redirect('incubator:job_application_detail', app_id=app.pk)
    if request.method == 'POST' and is_owner:
        new_status = request.POST.get('status')
        if (app.status not in ('hired', 'withdrawn', 'rejected') and new_status != app.status
                and new_status in ('reviewing', 'shortlisted', 'interview', 'hired', 'rejected')):
            app.status = new_status
            app.save()
            
            if new_status in ('rejected', 'hired'):
                interviews.filter(status='scheduled').update(status='cancelled')
            if new_status == 'shortlisted':
                Activity.objects.create(startup=app.job.startup, user=request.user, activity_type='job_application_shortlisted', description=f"Application shortlisted.")
            elif new_status == 'rejected':
                Activity.objects.create(startup=app.job.startup, user=request.user, activity_type='job_application_rejected', description=f"Application rejected.")
            elif new_status == 'hired':
                member, created = TeamMember.objects.get_or_create(
                    startup=app.job.startup, user=app.applicant,
                    defaults={'position': 'other', 'custom_position': app.job.title[:100],
                              'joined_at': timezone.now(), 'status': 'active'}
                )
                if not created and member.status != 'active':
                    member.status = 'active'
                    member.joined_at = timezone.now()
                    member.save(update_fields=['status', 'joined_at'])
                Activity.objects.create(startup=app.job.startup, user=request.user, activity_type='team_member_added', description=f"Hired {app.applicant.username} as {app.job.title}.")

            Notification.objects.create(
                recipient=app.applicant,
                actor=request.user,
                startup=app.job.startup,
                title="Application Status Updated",
                message=f"Your application for {app.job.title} is now {new_status}.",
                notification_type='job_application_status_changed',
                link_url=reverse('incubator:job_application_detail', args=[app.id])
            )
            messages.success(request, f"Status updated to {new_status}.")
            return redirect('incubator:job_application_detail', app_id=app.id)
            
    return render(request, 'incubator/job_application_detail.html', {'app': app, 'interviews': interviews, 'is_owner': is_owner, 'is_applicant': is_applicant})


# ----------------- INTERVIEWS -----------------

@login_required
@transaction.atomic
def interview_create(request, app_id):
    app = get_object_or_404(JobApplication.objects.select_for_update(), id=app_id)
    if request.user.role != 'founder' or app.job.startup.founder != request.user:
        raise PermissionDenied
        
    if app.status in ('hired', 'withdrawn', 'rejected'):
        raise PermissionDenied
    if request.method == 'POST':
        form = InterviewForm(request.POST)
        if form.is_valid():
            interview = form.save(commit=False)
            interview.application = app
            interview.interviewer = request.user
            interview.save()
            app.status = 'interview'
            app.save(update_fields=['status'])
            
            Activity.objects.create(startup=app.job.startup, user=request.user, activity_type='interview_scheduled', description=f"Interview scheduled with {app.applicant.username}.")
            Notification.objects.create(
                recipient=app.applicant,
                actor=request.user,
                startup=app.job.startup,
                title="Interview Scheduled",
                message=f"An interview has been scheduled for your application to {app.job.title}.",
                notification_type='interview_scheduled',
                link_url=reverse('incubator:job_application_detail', args=[app.id])
            )
            messages.success(request, 'Interview scheduled successfully.')
            return redirect('incubator:job_application_detail', app_id=app.id)
    else:
        form = InterviewForm()
    return render(request, 'incubator/interview_form.html', {'form': form, 'app': app})

@login_required
@transaction.atomic
def team_chat(request, startup_id=None):
    if startup_id:
        startup = get_object_or_404(Startup, id=startup_id)
    else:
        startup = get_active_startup(request.user, request.session)
        if not startup:
            messages.info(request, "You must register a startup first.")
            return redirect('incubator:register_startup')

    if not (request.user == startup.founder or request.user.role == 'admin' or is_active_team_member(request.user, startup) or request.user == startup.mentor):
        raise PermissionDenied

    from .models import TeamMessage
    if request.method == 'POST':
        content = request.POST.get('content', '').strip()
        if content and len(content) <= 4000:
            TeamMessage.objects.create(startup=startup, sender=request.user, content=content)
            
            # Send notifications to other team members
            team_users = [tm.user for tm in startup.team_members.filter(status='active').select_related('user') if tm.user != request.user]
            if startup.founder != request.user:
                team_users.append(startup.founder)
            
            for user in team_users:
                if user:
                    Notification.objects.create(
                        recipient=user,
                        actor=request.user,
                        startup=startup,
                        title="New Team Message",
                        message=f"{request.user.username} sent a message in team chat.",
                        notification_type='team_message',
                        link_url=reverse('incubator:team_chat_id', args=[startup.id])
                    )

            if startup_id:
                return redirect('incubator:team_chat_id', startup_id=startup_id)
            return redirect('incubator:team_chat')

    messages_qs = TeamMessage.objects.filter(startup=startup).select_related('sender')
    pages = Paginator(messages_qs, 50)
    messages_qs = pages.get_page(request.GET.get('page', pages.num_pages))
    if request.GET.get('fragment') == 'chat':
        return render(request, 'incubator/_chat.html', {'page': messages_qs})
    return render(request, 'incubator/team_chat.html', {'startup': startup, 'messages_qs': messages_qs})



from django.http import JsonResponse

@login_required
def api_startups(request):
    startups = visible_startups(request.user).select_related('founder', 'mentor').annotate(
        n_ideas=Count('ideas', distinct=True), n_milestones=Count('milestones', distinct=True),
        n_members=Count('team_members', filter=Q(team_members__status='active'), distinct=True)
    ).order_by('pk')
    page = Paginator(startups, 30).get_page(request.GET.get('page'))
    data = [dict(id=s.pk, name=s.name, tagline=s.tagline, category=s.category, stage=s.stage,
                 founder=s.founder.username, mentor=s.mentor.username if s.mentor else None,
                 created_at=s.created_at, total_ideas=s.n_ideas, total_milestones=s.n_milestones,
                 total_team_members=s.n_members) for s in page]
    return JsonResponse(dict(status='success', model='Startup', count=page.paginator.count, results=data))


@login_required
def api_ideas(request):
    ideas = Idea.objects.filter(startup__in=visible_startups(request.user)).select_related(
        'startup', 'creator').order_by('-created_at', '-pk')
    page = Paginator(ideas, 30).get_page(request.GET.get('page'))
    data = [dict(id=i.pk, title=i.title, startup=i.startup.name, creator=i.creator.username,
                 status=i.status, industry=i.industry, created_at=i.created_at) for i in page]
    return JsonResponse(dict(status='success', model='Idea', count=page.paginator.count, results=data))
