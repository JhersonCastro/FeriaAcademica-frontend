import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WorksService } from './works.service';

describe('WorksService', () => {
  let http: HttpTestingController;
  let service: WorksService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(WorksService);
  });

  afterEach(() => http.verify());

  it('sends the type of a link by name, not as a number', () => {
    service.addLink('w1', { type: 'Poster', linkUrl: 'https://canva.com/p' }).subscribe();

    const request = http.expectOne('/api/works/w1/artifacts');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ type: 'Poster', linkUrl: 'https://canva.com/p' });
    request.flush({ id: 'a1', version: 1 });
  });

  it('sends the type of a file by name in the form', () => {
    service.uploadFile('w1', 'Document', new File(['x'], 'informe.pdf')).subscribe();

    const request = http.expectOne('/api/works/w1/artifacts/file');
    expect((request.request.body as FormData).get('type')).toBe('Document');
    request.flush({ id: 'a1', version: 1 });
  });
});
