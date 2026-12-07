import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiErrorMessage, isRateLimited } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { FULL_NAME_MAX_LENGTH } from '../../../shared/forms/profile-validators';
import {
  passwordPolicyValidator,
  passwordsMatchValidator,
} from '../../../shared/forms/password-policy';
import { PasswordInput } from '../../../shared/ui/password-input/password-input';
import { PasswordStrength } from '../../../shared/ui/password-strength/password-strength';

/**
 * HU-001: anybody can create an account. It is born active and without roles: to take part in a
 * fair a professor has to invite the person. It does not sign in; the person goes to the login.
 */
@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink, PasswordInput, PasswordStrength],
  templateUrl: './register-page.html',
  host: { class: 'auth-page' },
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly fullNameMaxLength = FULL_NAME_MAX_LENGTH;

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      fullName: ['', [Validators.required, Validators.maxLength(FULL_NAME_MAX_LENGTH)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, passwordPolicyValidator]],
      confirmation: ['', Validators.required],
      policy: [false, Validators.requiredTrue],
    },
    { validators: passwordsMatchValidator('password', 'confirmation') },
  );

  protected readonly password = toSignal(this.form.controls.password.valueChanges, {
    initialValue: '',
  });
  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  /** The backend refused for too many sign-ups from this network (429): nothing to retry now. */
  protected readonly rateLimited = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected showError(name: 'fullName' | 'email' | 'policy'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected showPasswordError(): boolean {
    const control = this.form.controls.password;
    return control.invalid && (control.touched || this.submitted());
  }

  protected showConfirmationError(): boolean {
    const control = this.form.controls.confirmation;
    const mismatch = this.form.hasError('passwordMismatch');
    return (control.invalid || mismatch) && (control.touched || this.submitted());
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.rateLimited()) {
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);
    const { fullName, email, password } = this.form.getRawValue();
    const request = { fullName: fullName.trim(), email: email.trim(), password };
    this.auth.register(request).subscribe({
      next: () => {
        void this.router.navigate(['/login'], {
          queryParams: { notice: 'account-created', email: request.email },
        });
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        if (isRateLimited(error)) {
          this.rateLimited.set(true);
        } else {
          this.errorMessage.set(apiErrorMessage(error));
        }
      },
    });
  }
}
