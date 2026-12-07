import { NotificationDto } from '../models/notification';
import { describeNotification, notificationLink } from './notification-rules';

function reviewed(message: string): NotificationDto {
  return {
    id: '1',
    eventId: 'e1',
    type: 'WorkReviewed',
    message,
    isRead: false,
    createdAt: '2026-10-09T15:20:00Z',
  };
}

describe('notification rules (HU-022)', () => {
  it('translates an approved work', () => {
    expect(describeNotification(reviewed('Your work "Riego inteligente" was approved.'))).toEqual({
      title: 'Tu trabajo fue aprobado',
      text: 'Tu trabajo "Riego inteligente" fue aprobado.',
    });
  });

  it('translates a work sent back for correction', () => {
    const view = describeNotification(
      reviewed(
        'Your work "Riego" was sent back for correction: apply the feedback and submit it again.',
      ),
    );
    expect(view).toEqual({
      title: 'Tu trabajo fue devuelto para corregir',
      text: 'Tu trabajo "Riego" fue devuelto para corregir: aplica la retroalimentación y envíalo de nuevo.',
    });
  });

  it('reads the old "approved with changes" notices as sent back', () => {
    const view = describeNotification(
      reviewed(
        'Your work "Riego" was approved with changes: apply the feedback and submit it again.',
      ),
    );
    expect(view.title).toBe('Tu trabajo fue devuelto para corregir');
  });

  it('tells the reviewer about a submitted work and a corrected version', () => {
    const submitted = (message: string): NotificationDto => ({
      ...reviewed(message),
      type: 'WorkSubmitted',
    });
    expect(
      describeNotification(submitted('The work "Riego" was submitted for your review.')),
    ).toEqual({
      title: 'Trabajo por revisar',
      text: 'El trabajo "Riego" llegó a tu bandeja de revisión.',
    });
    expect(
      describeNotification(
        submitted('A corrected version of "Riego" was submitted for your review.'),
      ),
    ).toEqual({
      title: 'Versión corregida por revisar',
      text: 'Llegó la versión corregida de "Riego" a tu bandeja de revisión.',
    });
    expect(notificationLink(submitted('x'))).toEqual(['/reviews']);
  });

  it('translates a rejection', () => {
    expect(describeNotification(reviewed('Your work "Riego" was rejected.')).title).toBe(
      'Tu trabajo fue rechazado',
    );
  });

  it('keeps quotes that belong to the work title', () => {
    const view = describeNotification(reviewed('Your work "El "mejor" riego" was approved.'));
    expect(view.text).toBe('Tu trabajo "El "mejor" riego" fue aprobado.');
  });

  it('shows unknown notifications as received', () => {
    const unknown: NotificationDto = { ...reviewed('Something happened.'), type: 'Other' };
    expect(describeNotification(unknown)).toEqual({
      title: 'Notificación',
      text: 'Something happened.',
    });
  });

  it('links a reviewed work to the works list', () => {
    expect(notificationLink(reviewed('Your work "A" was approved.'))).toEqual(['/works']);
    expect(notificationLink({ ...reviewed('x'), type: 'Other' })).toBeNull();
  });
});
