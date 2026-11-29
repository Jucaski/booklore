import {Component, inject, OnDestroy, OnInit} from '@angular/core';
import {CommonModule} from '@angular/common';
import {Tooltip} from 'primeng/tooltip';
import {of, Subject} from 'rxjs';
import {catchError, takeUntil} from 'rxjs/operators';
import {
  CompletedBookCalendarResponse,
  UserStatsService
} from '../../../../../settings/user-management/user-stats.service';
import {UrlHelperService} from '../../../../../../shared/service/url-helper.service';
import {TranslocoDirective, TranslocoService} from '@jsverse/transloco';

interface CalendarDay {
  day: number;
  dateKey: string;
  books: CompletedBookCalendarResponse[];
}

@Component({
  selector: 'app-completed-books-calendar-chart',
  standalone: true,
  imports: [CommonModule, Tooltip, TranslocoDirective],
  templateUrl: './completed-books-calendar-chart.component.html',
  styleUrls: ['./completed-books-calendar-chart.component.scss']
})
export class CompletedBooksCalendarChartComponent implements OnInit, OnDestroy {
  private readonly userStatsService = inject(UserStatsService);
  private readonly urlHelperService = inject(UrlHelperService);
  private readonly t = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();
  private readonly booksByYear = new Map<number, CompletedBookCalendarResponse[]>();

  public currentDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  public monthTitle = '';
  public weekdayLabels: string[] = [];
  public calendarDays: CalendarDay[] = [];
  public monthBooks: CompletedBookCalendarResponse[] = [];
  public monthFinished = 0;
  public monthReadingTime = '-';
  public yearFinished = 0;
  public loading = true;

  ngOnInit(): void {
    this.weekdayLabels = Array.from({length: 7}, (_, index) =>
      new Date(2024, 0, 1 + index).toLocaleDateString(undefined, {weekday: 'short'})
    );
    this.loadYear(this.currentDate.getFullYear());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public changeMonth(delta: number): void {
    this.currentDate = new Date(
      this.currentDate.getFullYear(),
      this.currentDate.getMonth() + delta,
      1
    );
    const year = this.currentDate.getFullYear();
    if (this.booksByYear.has(year)) {
      this.loading = false;
      this.rebuildCalendar();
    } else {
      this.loadYear(year);
    }
  }

  public coverUrl(bookId: number): string {
    return this.urlHelperService.getDirectThumbnailUrl(bookId);
  }

  public bookTooltip(book: CompletedBookCalendarResponse): string {
    return this.t.translate('statsUser.completedBooksCalendar.bookTooltip', {
      title: book.bookTitle || this.t.translate('statsUser.completedBooksCalendar.unknownBook'),
      time: this.formatDuration(book.totalDurationSeconds ?? 0)
    });
  }

  private loadYear(year: number): void {
    this.loading = true;
    this.userStatsService.getCompletedBooksForCalendar(year)
      .pipe(
        takeUntil(this.destroy$),
        catchError((error) => {
          console.error('Error loading completed books calendar:', error);
          return of([]);
        })
      )
      .subscribe(data => {
        this.booksByYear.set(year, data);
        this.loading = false;
        if (this.currentDate.getFullYear() === year) {
          this.rebuildCalendar();
        }
      });
  }

  private rebuildCalendar(): void {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();
    const allBooks = this.booksByYear.get(year) ?? [];
    const booksByDay = new Map<string, CompletedBookCalendarResponse[]>();

    for (const book of allBooks) {
      const key = book.finishedDate?.substring(0, 10);
      if (!key) continue;
      const books = booksByDay.get(key) ?? [];
      books.push(book);
      booksByDay.set(key, books);
    }

    const firstDay = new Date(year, month, 1);
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days: CalendarDay[] = [];

    for (let i = 0; i < leadingBlanks; i++) {
      days.push({day: 0, dateKey: '', books: []});
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = this.dateKey(year, month, day);
      days.push({day, dateKey, books: booksByDay.get(dateKey) ?? []});
    }
    while (days.length % 7 !== 0) {
      days.push({day: 0, dateKey: '', books: []});
    }

    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    this.monthBooks = allBooks.filter(book => book.finishedDate?.startsWith(monthPrefix));
    this.monthFinished = this.monthBooks.length;
    this.monthReadingTime = this.formatDuration(
      this.monthBooks.reduce((sum, book) => sum + (book.totalDurationSeconds ?? 0), 0)
    );
    this.yearFinished = allBooks.length;
    this.monthTitle = firstDay.toLocaleDateString(undefined, {month: 'long', year: 'numeric'});
    this.calendarDays = days;
  }

  private dateKey(year: number, month: number, day: number): string {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  private formatDuration(seconds: number): string {
    const totalMinutes = Math.round(seconds / 60);
    if (totalMinutes < 1) return this.t.translate('statsUser.completedBooksCalendar.lessThanMinute');
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  }
}
