import { roleLabel } from './labels';

describe('role labels', () => {
  it('calls the global SuperAdmin role "Administrador" on screen', () => {
    expect(roleLabel('SuperAdmin')).toBe('Administrador');
  });

  it('names the other roles in Spanish', () => {
    expect(roleLabel('Coordinator')).toBe('Coordinador');
    expect(roleLabel('Teacher')).toBe('Profesor');
    expect(roleLabel('Jury')).toBe('Jurado');
  });

  it('shows a role it does not know as received', () => {
    expect(roleLabel('Visitor')).toBe('Visitor');
  });
});
