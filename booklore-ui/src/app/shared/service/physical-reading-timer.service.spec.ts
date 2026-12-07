import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {PhysicalReadingTimerService} from './physical-reading-timer.service';
import {ReadingSessionApiService} from './reading-session-api.service';
import {BookPatchService} from '../../features/book/service/book-patch.service';
import {BookService} from '../../features/book/service/book.service';
import {Book} from '../../features/book/model/book.model';

describe('PhysicalReadingTimerService', () => {
  let service: PhysicalReadingTimerService;
  let currentPage: number;
  const sessionApi = {createSession: vi.fn(() => of(void 0))};
  const bookPatch = {savePhysicalProgress: vi.fn(() => of(void 0))};
  const bookService = {
    getBookByIdFromAPI: vi.fn(() => of(book(currentPage))),
    handleBookUpdate: vi.fn()
  };

  const book = (page: number | null = null): Book => ({
    id: 7,
    libraryId: 1,
    libraryName: 'Shelf',
    isPhysical: true,
    metadata: {bookId: 7, title: 'Dune', pageCount: 400},
    physicalProgress: page == null ? undefined : {page, percentage: page / 4}
  } as Book);

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    vi.clearAllMocks();
    currentPage = 40;
    TestBed.configureTestingModule({
      providers: [
        {provide: ReadingSessionApiService, useValue: sessionApi},
        {provide: BookPatchService, useValue: bookPatch},
        {provide: BookService, useValue: bookService}
      ]
    });
    service = TestBed.inject(PhysicalReadingTimerService);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('counts only running time, not pauses', () => {
    service.start(book(40));
    vi.advanceTimersByTime(10 * 60_000);
    service.pause();
    vi.advanceTimersByTime(30 * 60_000);
    service.resume();
    vi.advanceTimersByTime(5 * 60_000);

    expect(service.elapsedMs()).toBe(15 * 60_000);
  });

  it('keeps the session in localStorage so it survives a reload', () => {
    service.start(book(40));
    vi.advanceTimersByTime(60_000);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {provide: ReadingSessionApiService, useValue: sessionApi},
        {provide: BookPatchService, useValue: bookPatch},
        {provide: BookService, useValue: bookService}
      ]
    });
    const reloaded = TestBed.inject(PhysicalReadingTimerService);

    expect(reloaded.session?.bookId).toBe(7);
    expect(reloaded.elapsedMs()).toBe(60_000);
  });

  it('refuses to start a second book while one is being timed', () => {
    service.start(book(40));
    expect(() => service.start({...book(), id: 8})).toThrow();
  });

  it('saves the page and records the session with pages and percentages on finish', () => {
    service.start(book(40));
    vi.advanceTimersByTime(20 * 60_000);

    service.finish(60).subscribe();

    expect(bookPatch.savePhysicalProgress).toHaveBeenCalledWith(7, 60, undefined);
    expect(sessionApi.createSession).toHaveBeenCalledWith(expect.objectContaining({
      bookId: 7,
      bookType: null,
      durationSeconds: 1200,
      startProgress: 10,
      endProgress: 15,
      progressDelta: 5,
      startLocation: '40',
      endLocation: '60'
    }));
    expect(service.session).toBeNull();
    expect(bookService.handleBookUpdate).toHaveBeenCalled();
  });

  it('sets the finished date when the last page is reached', () => {
    service.start(book(390));
    vi.advanceTimersByTime(60_000);

    service.finish(400).subscribe();

    expect(bookPatch.savePhysicalProgress).toHaveBeenCalledWith(7, 400, '2026-12-01T10:01:00.000Z');
  });

  it('does not move the page backwards when logging an older session', () => {
    currentPage = 120;
    service.logPastSession({
      bookId: 7,
      startTime: new Date('2026-11-20T21:00:00Z'),
      durationSeconds: 1800,
      startPage: 60,
      endPage: 90,
      pageCount: 400
    }).subscribe();

    expect(bookPatch.savePhysicalProgress).not.toHaveBeenCalled();
    expect(sessionApi.createSession).toHaveBeenCalledWith(expect.objectContaining({
      startTime: '2026-11-20T21:00:00.000Z',
      endTime: '2026-11-20T21:30:00.000Z',
      durationSeconds: 1800
    }));
  });
});
