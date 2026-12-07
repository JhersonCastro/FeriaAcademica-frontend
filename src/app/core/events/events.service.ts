import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AssignEventRoleRequest, EventRoleMember, TeamRole } from '../models/user';

export type EventStatus =
  'Configuration' | 'Published' | 'InProgress' | 'Closed' | 'Archived' | 'Cancelled';

/** Only these accept registrations and attendance. */
export const OPEN_EVENT_STATUSES: readonly EventStatus[] = ['Published', 'InProgress'];

export interface EventSummary {
  id: string;
  institutionId: string;
  name: string;
  /** `InProgress` is worked out by the backend while the Event stage is open. */
  status: EventStatus;
  /** When the fair happens: the dates of the Event stage, else the span of all its stages. */
  startDate: string | null;
  endDate: string | null;
  /** Seats for registrations; `null` means unlimited. */
  capacity: number | null;
  /** Registrations that were not cancelled. */
  registered: number;
  /** `null` when the event has no capacity. */
  availableSeats: number | null;
  /** Start of the Reception stage: no work can be created before it. */
  submissionOpensAt?: string | null;
  /** End of the Reception stage: no work can be created, attached or submitted after it. */
  submissionDeadline: string | null;
  /** Why the coordinator cancelled it; `null` unless it is `Cancelled`. */
  cancellationReason?: string | null;
}

/** `GET /api/events/{id}/participations/me`: what a new work is created under. */
export interface ParticipationDto {
  id: string;
  eventId: string;
  /** The professor whose invitation made the person a participant, if there was one. */
  invitedBy: string | null;
}

/** A person with the Teacher role in an event: the author picks the reviewer from them. */
export interface ProfessorDto {
  id: string;
  fullName: string;
}

export type StageType =
  | 'Configuration'
  | 'Call'
  | 'Nomination'
  | 'Reception'
  | 'Admission'
  | 'Registration'
  | 'Event'
  | 'Evaluation'
  | 'Results'
  | 'Publication';

export interface StageSchedule {
  /** ISO 8601 instants. */
  startDate: string;
  endDate: string;
}

/** Where a stage is in its own schedule. The backend sends `Scheduled`; the front derives the rest from the dates. */
export type StageStatus = 'Scheduled' | 'Open' | 'Closed';

/** `GET /api/events/{id}/stages`: a stage of the fair's timeline (UTC instants, `null` if none). */
export interface EventStageDto {
  type: StageType;
  /** Position in the natural sequence of stages (1 = Configuration ... 10 = Publication). */
  order?: number;
  status: StageStatus;
  startDate: string | null;
  endDate: string | null;
  /** Call, Nomination and Registration are optional; the rest are the minimum of a fair. */
  isRequired?: boolean;
}

/** `POST /api/events` (coordinator): the event is born in configuration. */
export interface CreateEventRequest {
  institutionId: string;
  name: string;
  /** `null` leaves the seats unlimited. */
  capacity: number | null;
}

@Injectable({ providedIn: 'root' })
export class EventsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/api/events`;

  list(): Observable<EventSummary[]> {
    return this.http.get<EventSummary[]>(this.baseUrl);
  }

  /** Coordinator: creates an event in configuration; the backend answers with its id. */
  create(request: CreateEventRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(this.baseUrl, request);
  }

  /** 404 when the signed-in person has no participation in the event. */
  myParticipation(eventId: string): Observable<ParticipationDto> {
    return this.http.get<ParticipationDto>(`${this.eventUrl(eventId)}/participations/me`);
  }

  professors(eventId: string): Observable<ProfessorDto[]> {
    return this.http.get<ProfessorDto[]>(`${this.eventUrl(eventId)}/professors`);
  }

  /** Coordinator: opens a configured event to registrations. Needs at least one active stage. */
  publish(eventId: string): Observable<void> {
    return this.http.post<void>(`${this.eventUrl(eventId)}/publish`, null);
  }

  /** Coordinator: ends the event; certificates become available and registrations and the evaluation stop. */
  close(eventId: string): Observable<void> {
    return this.http.post<void>(`${this.eventUrl(eventId)}/close`, null);
  }

  /** Coordinator: cancels a fair that has not closed yet; the reason is required. */
  cancel(eventId: string, reason: string): Observable<void> {
    return this.http.post<void>(`${this.eventUrl(eventId)}/cancel`, { reason });
  }

  /** Coordinator: archives a closed fair. */
  archive(eventId: string): Observable<void> {
    return this.http.post<void>(`${this.eventUrl(eventId)}/archive`, null);
  }

  /** Coordinator: `null` removes the limit; it cannot go below the people already registered. */
  setCapacity(eventId: string, capacity: number | null): Observable<void> {
    return this.http.put<void>(`${this.eventUrl(eventId)}/capacity`, { capacity });
  }

  /** Coordinator: the end of the Reception stage is the submission deadline of the works. */
  scheduleStage(eventId: string, type: StageType, schedule: StageSchedule): Observable<void> {
    return this.http.put<void>(`${this.eventUrl(eventId)}/stages/${type}`, schedule);
  }

  /**
   * Coordinator: several stages at once (the ones not sent stay as they are). The rules between
   * stages are checked once all are applied, so moving stages that depend on each other works.
   */
  scheduleStages(
    eventId: string,
    stages: readonly ({ type: StageType } & StageSchedule)[],
  ): Observable<void> {
    return this.http.put<void>(`${this.eventUrl(eventId)}/stages`, { stages });
  }

  /** Coordinator (T-13): the stages in the fair's timeline, in date order. Removed ones are not listed. */
  stages(eventId: string): Observable<EventStageDto[]> {
    return this.http.get<EventStageDto[]>(`${this.eventUrl(eventId)}/stages`);
  }

  /**
   * Coordinator: takes a stage out of the timeline (it keeps no dates; scheduling it again puts it
   * back). Once the fair is published its required stages cannot be removed.
   */
  removeStage(eventId: string, type: StageType): Observable<void> {
    return this.http.delete<void>(`${this.eventUrl(eventId)}/stages/${type}`);
  }

  /** Coordinator: who holds a role in this fair (teachers, jury, participants, attendees). One row per person and role. */
  roles(eventId: string): Observable<EventRoleMember[]> {
    return this.http.get<EventRoleMember[]>(`${this.eventUrl(eventId)}/roles`);
  }

  /** Coordinator: gives a teacher or jury role in this fair. */
  assignRole(eventId: string, request: AssignEventRoleRequest): Observable<void> {
    return this.http.post<void>(`${this.eventUrl(eventId)}/roles`, request);
  }

  /**
   * Coordinator: takes a teacher or jury member out of the fair. The backend refuses while
   * something depends on them (students or works to review, scores already given).
   */
  removeRole(eventId: string, userId: string, role: TeamRole): Observable<void> {
    return this.http.delete<void>(
      `${this.eventUrl(eventId)}/roles/${encodeURIComponent(userId)}/${role}`,
    );
  }

  private eventUrl(eventId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(eventId)}`;
  }
}
