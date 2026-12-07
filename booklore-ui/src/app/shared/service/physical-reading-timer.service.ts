import {inject, Injectable, NgZone} from '@angular/core';
import {BehaviorSubject, Observable, Subject, of} from 'rxjs';
import {map, switchMap, tap} from 'rxjs/operators';
import {Book} from '../../features/book/model/book.model';
import {BookPatchService} from '../../features/book/service/book-patch.service';
import {BookService} from '../../features/book/service/book.service';
import {ReadingSessionApiService} from './reading-session-api.service';

/**
 * A reading session of a physical book, timed manually by the user.
 * Kept in localStorage so it survives page reloads, navigation and closed tabs.
 */
export interface ActivePhysicalSession {
  bookId: number;
  bookTitle: string;
  pageCount: number | null;
  startPage: number;
  /** When the session was first started (ISO). */
  startedAt: string;
  /** Reading time of the segments before the current one, in ms. */
  accumulatedMs: number;
  /** When the current running segment started (ISO); null while paused. */
  runningSince: string | null;
}

export interface PastPhysicalSession {
  bookId: number;
  startTime: Date;
  durationSeconds: number;
  startPage: number;
  endPage: number;
  pageCount: number | null;
}

const STORAGE_KEY = 'booklore.physicalReadingSession';

@Injectable({providedIn: 'root'})
export class PhysicalReadingTimerService {
  private readonly bookPatchService = inject(BookPatchService);
  private readonly bookService = inject(BookService);
  private readonly sessionApi = inject(ReadingSessionApiService);
  private readonly zone = inject(NgZone);

  private readonly sessionSubject = new BehaviorSubject<ActivePhysicalSession | null>(this.load());
  readonly session$ = this.sessionSubject.asObservable();

  /** Emits the book id after a session has been saved, so session lists can reload. */
  readonly sessionSaved$ = new Subject<number>();

  constructor() {
    // Keep several open tabs in sync.
    window.addEventListener('storage', event => {
      if (event.key === STORAGE_KEY) {
        this.zone.run(() => this.sessionSubject.next(this.load()));
      }
    });
  }

  get session(): ActivePhysicalSession | null {
    return this.sessionSubject.value;
  }

  isActiveFor(bookId: number): boolean {
    return this.session?.bookId === bookId;
  }

  isRunning(): boolean {
    return !!this.session?.runningSince;
  }

  elapsedMs(session: ActivePhysicalSession | null = this.session, now: number = Date.now()): number {
    if (!session) return 0;
    const running = session.runningSince ? Math.max(0, now - Date.parse(session.runningSince)) : 0;
    return session.accumulatedMs + running;
  }

  /** The page the user is on, from the saved progress of the book. */
  static currentPage(book: Book): number {
    return book.physicalProgress?.page ?? 0;
  }

  start(book: Book): void {
    if (this.session && this.session.bookId !== book.id) {
      throw new Error('Another physical reading session is already active');
    }
    if (this.session) {
      this.resume();
      return;
    }
    const now = new Date().toISOString();
    this.save({
      bookId: book.id,
      bookTitle: book.metadata?.title ?? '',
      pageCount: book.metadata?.pageCount ?? null,
      startPage: PhysicalReadingTimerService.currentPage(book),
      startedAt: now,
      accumulatedMs: 0,
      runningSince: now
    });
  }

  pause(): void {
    const session = this.session;
    if (!session?.runningSince) return;
    this.save({...session, accumulatedMs: this.elapsedMs(session), runningSince: null});
  }

  resume(): void {
    const session = this.session;
    if (!session || session.runningSince) return;
    this.save({...session, runningSince: new Date().toISOString()});
  }

  discard(): void {
    this.save(null);
  }

  /** Stops the timer, saves the new page and records the session. */
  finish(endPage: number): Observable<void> {
    const session = this.session;
    if (!session) return of(void 0);
    const end = new Date();
    const durationSeconds = Math.round(this.elapsedMs(session, end.getTime()) / 1000);
    return this.record({
      bookId: session.bookId,
      startTime: new Date(session.startedAt),
      durationSeconds,
      startPage: session.startPage,
      endPage,
      pageCount: session.pageCount
    }, end, false).pipe(tap(() => this.save(null)));
  }

  /** Records a session that was read without the timer. */
  logPastSession(past: PastPhysicalSession): Observable<void> {
    const end = new Date(past.startTime.getTime() + past.durationSeconds * 1000);
    return this.record(past, end, true);
  }

  private record(s: PastPhysicalSession, endTime: Date, onlyForward: boolean): Observable<void> {
    const percent = (page: number) =>
      s.pageCount && s.pageCount > 0 ? Math.round(Math.min(page, s.pageCount) / s.pageCount * 1000) / 10 : undefined;
    const startProgress = percent(s.startPage);
    const endProgress = percent(s.endPage);

    const saveSession$ = s.durationSeconds > 0
      ? this.sessionApi.createSession({
        bookId: s.bookId,
        bookType: null,
        startTime: s.startTime.toISOString(),
        endTime: endTime.toISOString(),
        durationSeconds: s.durationSeconds,
        durationFormatted: PhysicalReadingTimerService.formatDuration(s.durationSeconds),
        startProgress,
        endProgress,
        progressDelta: startProgress != null && endProgress != null
          ? Math.round((endProgress - startProgress) * 10) / 10
          : undefined,
        startLocation: String(s.startPage),
        endLocation: String(s.endPage)
      })
      : of(void 0);

    // A past session only moves the bookmark forward; the timer always sets the page the user is on now.
    return this.bookService.getBookByIdFromAPI(s.bookId, false).pipe(
      switchMap(book => {
        const currentPage = PhysicalReadingTimerService.currentPage(book);
        const moves = onlyForward ? s.endPage > currentPage : s.endPage !== currentPage;
        const finished = !!s.pageCount && s.endPage >= s.pageCount;
        const saveProgress$ = moves
          ? this.bookPatchService.savePhysicalProgress(s.bookId, s.endPage, finished ? endTime.toISOString() : undefined)
          : of(void 0);
        return saveProgress$.pipe(switchMap(() => saveSession$));
      }),
      // Refresh the book so progress, status and finished date show up everywhere.
      switchMap(() => this.bookService.getBookByIdFromAPI(s.bookId, true)),
      tap(book => {
        this.bookService.handleBookUpdate(book);
        this.sessionSaved$.next(s.bookId);
      }),
      map(() => void 0)
    );
  }

  static formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
  }

  static formatClock(ms: number): string {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  private save(session: ActivePhysicalSession | null): void {
    if (session) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    this.sessionSubject.next(session);
  }

  private load(): ActivePhysicalSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) as ActivePhysicalSession : null;
    } catch {
      return null;
    }
  }
}
