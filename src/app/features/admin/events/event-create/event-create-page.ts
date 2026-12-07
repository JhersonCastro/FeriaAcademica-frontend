import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../../core/api/api-error';
import { ActiveEventStore } from '../../../../core/events/active-event.store';
import { EventsService } from '../../../../core/events/events.service';
import { InstitutionsService } from '../../../../core/institutions/institutions.service';

/** The backend stores the name in 200 characters. */
const NAME_MAX_LENGTH = 200;

/**
 * Coordinator (HU-005): creates a fair. It is born in configuration; its stages and its
 * publication are done afterwards from its configuration page.
 */
@Component({
  selector: 'app-event-create-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './event-create-page.html',
  host: { class: 'page-content' },
})
export class EventCreatePage {
  private readonly events = inject(EventsService);
  private readonly institutionsApi = inject(InstitutionsService);
  private readonly activeEvents = inject(ActiveEventStore);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly nameMaxLength = NAME_MAX_LENGTH;
  protected readonly form = this.fb.group({
    institutionId: ['', Validators.required],
    name: ['', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]],
    capacity: this.fb.control<number | null>(null, [Validators.min(1)]),
  });

  /** The active institutions, where the fair can be created. */
  protected readonly institutions = signal<{ id: string; label: string }[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    this.institutionsApi.list().subscribe({
      next: (items) => {
        const choices = items
          .filter((item) => item.isActive)
          .map((item) => ({
            id: item.id,
            label: item.acronym ? `${item.name} (${item.acronym})` : item.name,
          }));
        this.institutions.set(choices);
        if (choices.length === 1) {
          this.form.controls.institutionId.setValue(choices[0].id);
        }
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected showError(name: 'institutionId' | 'name' | 'capacity'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { institutionId, name, capacity } = this.form.getRawValue();
    this.saving.set(true);
    this.errorMessage.set(null);
    this.events.create({ institutionId, name: name.trim(), capacity }).subscribe({
      next: ({ id }) => {
        // The coordinator picks its "feria activa" among every fair: the new one has to be there.
        this.activeEvents.refresh();
        void this.router.navigate(['/admin/events', id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(apiErrorMessage(error));
      },
    });
  }
}
