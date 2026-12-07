import { Routes } from '@angular/router';
import {
  anyEventRoleGuard,
  attendanceStaffGuard,
  authGuard,
  coordinatorGuard,
  evaluationEditorGuard,
  eventRoleGuard,
  guestGuard,
  superAdminGuard,
} from './core/auth/auth.guards';
import { AppShell } from './layout/app-shell/app-shell';
import { PublicLayout } from './layout/public-layout/public-layout';

export const routes: Routes = [
  // Signed-in area. Evaluated first: its guard sends `/` to login. A public layout listed before
  // it would match `/` with no child and render an empty card.
  {
    path: '',
    component: AppShell,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Inicio',
        loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage),
      },
      {
        path: 'profile',
        title: 'Mis datos y perfil',
        loadComponent: () => import('./features/profile/profile-page').then((m) => m.ProfilePage),
      },
      {
        path: 'admin/users',
        canActivate: [superAdminGuard],
        children: [
          {
            path: '',
            title: 'Usuarios',
            loadComponent: () =>
              import('./features/admin/users/user-list/user-list-page').then(
                (m) => m.UserListPage,
              ),
          },
          {
            path: 'new',
            title: 'Crear usuario',
            loadComponent: () =>
              import('./features/admin/users/user-create/user-create-page').then(
                (m) => m.UserCreatePage,
              ),
          },
          {
            path: ':id',
            title: 'Detalle de usuario',
            loadComponent: () =>
              import('./features/admin/users/user-detail/user-detail-page').then(
                (m) => m.UserDetailPage,
              ),
          },
          {
            path: ':id/edit',
            title: 'Editar usuario',
            loadComponent: () =>
              import('./features/admin/users/user-edit/user-edit-page').then(
                (m) => m.UserEditPage,
              ),
          },
        ],
      },
      {
        path: 'events/:eventId/invitations/new',
        title: 'Invitar a la feria',
        canActivate: [eventRoleGuard('Teacher')],
        loadComponent: () => import('./features/events/invite/invite-page').then((m) => m.InvitePage),
      },
      {
        path: 'events/:eventId/jury',
        title: 'Calificar trabajos',
        canActivate: [eventRoleGuard('Jury')],
        loadComponent: () =>
          import('./features/jury/jury-works/jury-works-page').then((m) => m.JuryWorksPage),
      },
      {
        path: 'works',
        canActivate: [anyEventRoleGuard('Participant')],
        children: [
          {
            path: '',
            title: 'Mis trabajos',
            loadComponent: () =>
              import('./features/works/my-works/my-works-page').then((m) => m.MyWorksPage),
          },
          {
            path: 'new',
            title: 'Nuevo trabajo',
            loadComponent: () =>
              import('./features/works/create-work/create-work-page').then(
                (m) => m.CreateWorkPage,
              ),
          },
          {
            path: ':workId',
            title: 'Mi trabajo',
            loadComponent: () =>
              import('./features/works/work-detail/work-detail-page').then((m) => m.WorkDetailPage),
          },
        ],
      },
      {
        path: 'reviews',
        canActivate: [anyEventRoleGuard('Teacher')],
        children: [
          {
            path: '',
            title: 'Revisar trabajos',
            loadComponent: () =>
              import('./features/reviews/review-queue/review-queue-page').then(
                (m) => m.ReviewQueuePage,
              ),
          },
          {
            // Before ':workId', or "approved" would be taken for a work id.
            path: 'approved',
            title: 'Trabajos aprobados',
            loadComponent: () =>
              import('./features/reviews/approved-works/approved-works-page').then(
                (m) => m.ApprovedWorksPage,
              ),
          },
          {
            path: ':workId',
            title: 'Revisar trabajo',
            loadComponent: () =>
              import('./features/reviews/review-work/review-work-page').then(
                (m) => m.ReviewWorkPage,
              ),
          },
        ],
      },
      {
        path: 'events/:eventId/evaluation',
        title: 'Preguntas de evaluación',
        canActivate: [evaluationEditorGuard],
        loadComponent: () =>
          import('./features/evaluation/questions/evaluation-questions-page').then(
            (m) => m.EvaluationQuestionsPage,
          ),
      },
      {
        path: 'evaluate',
        children: [
          {
            path: '',
            title: 'Evaluar trabajos',
            loadComponent: () =>
              import('./features/evaluation/pending/evaluate-list-page').then(
                (m) => m.EvaluateListPage,
              ),
          },
          {
            path: ':eventId/:workId',
            title: 'Evaluar trabajo',
            loadComponent: () =>
              import('./features/evaluation/answer/evaluate-work-page').then(
                (m) => m.EvaluateWorkPage,
              ),
          },
        ],
      },
      {
        path: 'certificates',
        title: 'Mis certificados',
        loadComponent: () =>
          import('./features/certificates/my-certificates/my-certificates-page').then(
            (m) => m.MyCertificatesPage,
          ),
      },
      {
        path: 'notifications',
        title: 'Notificaciones',
        loadComponent: () =>
          import('./features/notifications/notifications-page').then((m) => m.NotificationsPage),
      },
      {
        path: 'admin/institutions',
        canActivate: [superAdminGuard],
        children: [
          {
            path: '',
            title: 'Instituciones',
            loadComponent: () =>
              import('./features/admin/institutions/institution-list/institution-list-page').then(
                (m) => m.InstitutionListPage,
              ),
          },
          {
            path: 'new',
            title: 'Crear institución',
            loadComponent: () =>
              import('./features/admin/institutions/institution-form/institution-form-page').then(
                (m) => m.InstitutionFormPage,
              ),
          },
          {
            path: ':institutionId',
            title: 'Editar institución',
            loadComponent: () =>
              import('./features/admin/institutions/institution-form/institution-form-page').then(
                (m) => m.InstitutionFormPage,
              ),
          },
        ],
      },
      {
        path: 'admin/audit',
        title: 'Auditoría',
        canActivate: [superAdminGuard],
        loadComponent: () => import('./features/admin/audit/audit-page').then((m) => m.AuditPage),
      },
      {
        path: 'admin/events',
        canActivate: [coordinatorGuard],
        children: [
          {
            path: '',
            title: 'Ferias',
            loadComponent: () =>
              import('./features/admin/events/event-list/event-list-page').then(
                (m) => m.EventListPage,
              ),
          },
          {
            path: 'new',
            title: 'Crear feria',
            loadComponent: () =>
              import('./features/admin/events/event-create/event-create-page').then(
                (m) => m.EventCreatePage,
              ),
          },
          {
            path: ':eventId/team',
            title: 'Equipo de la feria',
            loadComponent: () =>
              import('./features/admin/events/event-team/event-team-page').then(
                (m) => m.EventTeamPage,
              ),
          },
          {
            path: ':eventId/dashboard',
            title: 'Dashboard de la feria',
            loadComponent: () =>
              import('./features/dashboard/event-dashboard/event-dashboard-page').then(
                (m) => m.EventDashboardPage,
              ),
          },
          {
            path: ':eventId/certificate',
            title: 'Plantilla del certificado',
            loadComponent: () =>
              import('./features/admin/events/certificate-template/certificate-template-page').then(
                (m) => m.CertificateTemplatePage,
              ),
          },
          {
            path: ':eventId',
            title: 'Configurar feria',
            loadComponent: () =>
              import('./features/admin/events/event-config/event-config-page').then(
                (m) => m.EventConfigPage,
              ),
          },
        ],
      },
      {
        path: 'admin/report',
        title: 'Informe del evento',
        canActivate: [coordinatorGuard],
        loadComponent: () =>
          import('./features/reports/event-report/event-report-page').then(
            (m) => m.EventReportPage,
          ),
      },
      {
        path: 'my-qr',
        title: 'Mi QR',
        loadComponent: () =>
          import('./features/attendance/my-qr/my-qr-page').then((m) => m.MyQrPage),
      },
      {
        path: 'events/:eventId/attendance',
        canActivate: [attendanceStaffGuard],
        children: [
          {
            path: '',
            title: 'Afluencia',
            loadComponent: () =>
              import('./features/attendance/turnout/turnout-page').then((m) => m.TurnoutPage),
          },
          {
            path: 'scan',
            title: 'Check-in',
            loadComponent: () =>
              import('./features/attendance/scanner/scanner-page').then((m) => m.ScannerPage),
          },
        ],
      },
      {
        path: 'unauthorized',
        title: 'No autorizado',
        loadComponent: () =>
          import('./features/errors/unauthorized-page').then((m) => m.UnauthorizedPage),
      },
    ],
  },

  // Public screens, most of them opened from links in emails.
  {
    path: '',
    component: PublicLayout,
    children: [
      {
        path: 'login',
        title: 'Inicio de sesión',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/login/login-page').then((m) => m.LoginPage),
      },
      {
        path: 'register',
        title: 'Crear cuenta',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/register/register-page').then((m) => m.RegisterPage),
      },
      {
        path: 'forgot-password',
        title: 'Recuperar contraseña',
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password-page').then(
            (m) => m.ForgotPasswordPage,
          ),
      },
      {
        path: 'account/set-password',
        title: 'Definir contraseña',
        data: { mode: 'set' },
        loadComponent: () =>
          import('./features/auth/reset-password/reset-password-page').then(
            (m) => m.ResetPasswordPage,
          ),
      },
      {
        path: 'account/reset-password',
        title: 'Restablecer contraseña',
        data: { mode: 'reset' },
        loadComponent: () =>
          import('./features/auth/reset-password/reset-password-page').then(
            (m) => m.ResetPasswordPage,
          ),
      },
      {
        path: 'invitations/:token',
        title: 'Aceptar invitación',
        loadComponent: () =>
          import('./features/invitations/accept-invitation/accept-invitation-page').then(
            (m) => m.AcceptInvitationPage,
          ),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
