from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    FiliereViewSet, TeamViewSet, TopicViewSet, SubmissionViewSet, DefenseViewSet,
    DepartmentViewSet, AnnouncementViewSet, AcademicYearViewSet, MessageViewSet,
    NotificationViewSet, TopicImportView, MilestoneViewSet
)
from .auth_views import (
    RegisterView, LoginView, MeView, UserListView, WhitelistView, WhitelistImportView,
    EncadrantStudentsView, ProfileUpdateView, ChangePasswordView,
    ForgotPasswordView, ResetPasswordView,
)

router = DefaultRouter()
router.register(r'filieres', FiliereViewSet)
router.register(r'teams', TeamViewSet)
router.register(r'topics', TopicViewSet)
router.register(r'submissions', SubmissionViewSet)
router.register(r'defenses', DefenseViewSet)
router.register(r'departments', DepartmentViewSet)
router.register(r'announcements', AnnouncementViewSet)
router.register(r'academic-years', AcademicYearViewSet)
router.register(r'messages', MessageViewSet, basename='message')
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'milestones', MilestoneViewSet)

urlpatterns = [
    # ⚠ topics/import/ MUST be before include(router.urls) so it isn't caught by topics/<pk>/
    path('topics/import/', TopicImportView.as_view(), name='topic_import'),
    path('', include(router.urls)),
    path('auth/register/', RegisterView.as_view(), name='auth_register'),
    path('auth/login/', LoginView.as_view(), name='auth_login'),
    path('auth/me/', MeView.as_view(), name='auth_me'),
    path('auth/profile/', ProfileUpdateView.as_view(), name='auth_profile_update'),
    path('auth/change-password/', ChangePasswordView.as_view(), name='auth_change_password'),
    path('auth/forgot-password/', ForgotPasswordView.as_view(), name='auth_forgot_password'),
    path('auth/reset-password/', ResetPasswordView.as_view(), name='auth_reset_password'),
    path('auth/users/', UserListView.as_view(), name='auth_users_list'),
    path('auth/users/<int:pk>/', UserListView.as_view(), name='auth_user_detail'),
    # Whitelist management (Admin only)
    path('auth/whitelist/', WhitelistView.as_view(), name='whitelist_list'),
    path('auth/whitelist/<int:pk>/', WhitelistView.as_view(), name='whitelist_detail'),
    path('auth/whitelist/import/', WhitelistImportView.as_view(), name='whitelist_import'),
    path('auth/encadrant-students/', EncadrantStudentsView.as_view(), name='encadrant_students'),
]
