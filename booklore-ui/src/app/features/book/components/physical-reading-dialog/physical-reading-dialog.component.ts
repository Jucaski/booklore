import {Component, DestroyRef, inject, OnInit} from '@angular/core';
import {AsyncPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {DynamicDialogConfig, DynamicDialogRef} from 'primeng/dynamicdialog';
import {Button} from 'primeng/button';
import {InputNumber} from 'primeng/inputnumber';
import {DatePicker} from 'primeng/datepicker';
import {MessageService} from 'primeng/api';
import {TranslocoDirective, TranslocoService} from '@jsverse/transloco';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {interval, map, startWith} from 'rxjs';
import {Book} from '../../model/book.model';
import {ActivePhysicalSession, PhysicalReadingTimerService} from '../../../../shared/service/physical-reading-timer.service';

export type PhysicalReadingDialogMode = 'timer' | 'log';

@Component({
  selector: 'app-physical-reading-dialog',
  standalone: true,
  templateUrl: './physical-reading-dialog.component.html',
  styleUrl: './physical-reading-dialog.component.scss',
  imports: [AsyncPipe, FormsModule, Button, InputNumber, DatePicker, TranslocoDirective]
})
export class PhysicalReadingDialogComponent implements OnInit {
  private readonly dialogRef = inject(DynamicDialogRef);
  private readonly config = inject(DynamicDialogConfig);
  private readonly timer = inject(PhysicalReadingTimerService);
  private readonly messageService = inject(MessageService);
  private readonly t = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  book!: Book;
  mode: PhysicalReadingDialogMode = 'timer';

  session: ActivePhysicalSession | null = null;
  /** True once the user pressed Stop and is entering the page. */
  stopping = false;
  saving = false;

  startPage = 0;
  endPage: number | null = null;

  // Log a past session
  readonly today = new Date();
  logDate: Date = new Date();
  logHours: number | null = 0;
  logMinutes: number | null = 30;

  readonly clock$ = interval(1000).pipe(
    startWith(0),
    map(() => PhysicalReadingTimerService.formatClock(this.timer.elapsedMs()))
  );

  ngOnInit(): void {
    this.book = this.config.data.book;
    this.mode = this.config.data.mode ?? 'timer';
    this.startPage = PhysicalReadingTimerService.currentPage(this.book);
    this.endPage = this.startPage;

    this.timer.session$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(session => {
        this.session = session;
        if (session?.bookId === this.book.id) {
          this.startPage = session.startPage;
        }
      });
  }

  get pageCount(): number | null {
    return this.book.metadata?.pageCount ?? null;
  }

  /** A session of another book is running: it has to be finished first. */
  get otherSession(): ActivePhysicalSession | null {
    return this.session && this.session.bookId !== this.book.id ? this.session : null;
  }

  get ownSession(): ActivePhysicalSession | null {
    return this.session?.bookId === this.book.id ? this.session : null;
  }

  get running(): boolean {
    return !!this.ownSession?.runningSince;
  }

  percentFor(page: number | null): number | null {
    if (page == null || !this.pageCount) return null;
    return Math.round(Math.min(page, this.pageCount) / this.pageCount * 1000) / 10;
  }

  isValidPage(page: number | null): boolean {
    return page != null && page >= 0 && (!this.pageCount || page <= this.pageCount);
  }

  start(): void {
    this.timer.start({
      ...this.book,
      physicalProgress: {page: this.startPage, percentage: this.percentFor(this.startPage) ?? 0}
    });
  }

  pause(): void {
    this.timer.pause();
  }

  resume(): void {
    this.timer.resume();
  }

  stop(): void {
    this.timer.pause();
    this.endPage = this.ownSession?.startPage ?? this.startPage;
    this.stopping = true;
  }

  backToTimer(): void {
    this.stopping = false;
    this.timer.resume();
  }

  discard(): void {
    this.timer.discard();
    this.stopping = false;
  }

  finish(): void {
    if (!this.isValidPage(this.endPage) || this.saving) return;
    this.saving = true;
    this.timer.finish(this.endPage!).subscribe({
      next: () => {
        this.saving = false;
        this.toastSaved();
        this.dialogRef.close(true);
      },
      error: () => {
        this.saving = false;
        this.toastError();
      }
    });
  }

  get logDurationSeconds(): number {
    return ((this.logHours ?? 0) * 60 + (this.logMinutes ?? 0)) * 60;
  }

  canLog(): boolean {
    return this.logDurationSeconds > 0
      && !!this.logDate && this.logDate.getTime() <= Date.now()
      && this.isValidPage(this.startPage) && this.isValidPage(this.endPage)
      && this.endPage! >= this.startPage;
  }

  logSession(): void {
    if (!this.canLog() || this.saving) return;
    this.saving = true;
    this.timer.logPastSession({
      bookId: this.book.id,
      startTime: this.logDate,
      durationSeconds: this.logDurationSeconds,
      startPage: this.startPage,
      endPage: this.endPage!,
      pageCount: this.pageCount
    }).subscribe({
      next: () => {
        this.saving = false;
        this.toastSaved();
        this.dialogRef.close(true);
      },
      error: () => {
        this.saving = false;
        this.toastError();
      }
    });
  }

  close(): void {
    this.dialogRef.close();
  }

  private toastSaved(): void {
    this.messageService.add({
      severity: 'success',
      summary: this.t.translate('book.physicalReading.toast.savedSummary'),
      detail: this.t.translate('book.physicalReading.toast.savedDetail', {title: this.book.metadata?.title ?? ''})
    });
  }

  private toastError(): void {
    this.messageService.add({
      severity: 'error',
      summary: this.t.translate('book.physicalReading.toast.errorSummary'),
      detail: this.t.translate('book.physicalReading.toast.errorDetail')
    });
  }
}
