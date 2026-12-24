from django.db.models import Q
from .models import Startup, TeamMember


def visible_startups(user):
    if user.role == 'admin':
        return Startup.objects.all()
    return Startup.objects.filter(
        Q(founder=user) | Q(mentor=user) |
        Q(team_members__user=user, team_members__status='active')
    ).distinct()


def is_active_team_member(user, startup):
    return TeamMember.objects.filter(startup=startup, user=user, status='active').exists()


def owned_startup(user):
    return getattr(user, 'startup', None) if user.role == 'founder' else None


def get_active_startup(user, session=None):
    selected = (session or {}).get('workspace')
    if selected:
        startup = visible_startups(user).filter(pk=selected).first()
        if startup:
            return startup
    own = owned_startup(user)
    if own:
        return own
    member = user.startup_teams.filter(status='active').select_related('startup').first()
    return member.startup if member else None
