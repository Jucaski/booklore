import {Component, inject, OnDestroy, OnInit} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {BaseChartDirective} from 'ng2-charts';
import {Tooltip} from 'primeng/tooltip';
import {Select} from 'primeng/select';
import {ChartConfiguration, ChartData} from 'chart.js';
import {EMPTY, Subject, Subscription} from 'rxjs';
import {catchError, filter, first, takeUntil} from 'rxjs/operators';
import {BookService} from '../../../../../book/service/book.service';
import {Book, ReadStatus} from '../../../../../book/model/book.model';
import {
  ReadingSessionApiService,
  ReadingSessionResponse
} from '../../../../../../shared/service/reading-session-api.service';
import {TranslocoDirective, TranslocoService} from '@jsverse/transloco';

interface CompletedBookOption {
  label: string;
  value: number;
  dateFinished?: string;
}

@Component({
  selector: 'app-book-completion-time-chart',
  standalone: true,
  imports: [CommonModule, FormsModule, BaseChartDirective, Tooltip, Select, TranslocoDirective],
  templateUrl: './book-completion-time-chart.component.html',
  styleUrls: ['./book-completion-time-chart.component.scss']
})
export class BookCompletionTimeChartComponent implements OnInit, OnDestroy {
  private readonly bookService = inject(BookService);
  private readonly readingSessionService = inject(ReadingSessionApiService);
  private readonly t = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();
  private sessionSubscription?: Subscription;

  public readonly chartType = 'bar' as const;
  public chartData: ChartData<'bar', number[], string> = {labels: [], datasets: []};
  public bookOptions: CompletedBookOption[] = [];
  public selectedBookId: number | null = null;
  public sessions: ReadingSessionResponse[] = [];
  public booksLoaded = false;

  public totalSessions = 0;
  public totalTime = '-';
  public avgSession = '-';

  public readonly chartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {duration: 400},
    layout: {padding: {top: 10, right: 20}},
    plugins: {
      legend: {display: false},
      tooltip: {
        enabled: true,
        backgroundColor: 'rgba(0, 0, 0, 0.9)',
        titleColor: '#ffffff',
        bodyColor: '#ffffff',
        cornerRadius: 6,
        padding: 10,
        callbacks: {
          title: (items) => {
            const index = items[0]?.dataIndex ?? 0;
            return this.t.translate('statsUser.bookCompletionTime.sessionNumber', {number: index + 1});
          },
          label: (ctx) => {
            const session = this.sessions[ctx.dataIndex];
            if (!session) return '';
            const lines = [
              this.t.translate('statsUser.bookCompletionTime.tooltipDate', {
                date: new Date(session.startTime).toLocaleString()
              }),
              this.t.translate('statsUser.bookCompletionTime.tooltipDuration', {
                duration: this.formatDuration((session.durationSeconds ?? 0) / 60)
              })
            ];
            if (session.startProgress != null && session.endProgress != null) {
              lines.push(this.t.translate('statsUser.bookCompletionTime.tooltipProgress', {
                start: Math.round(session.startProgress * 100),
                end: Math.round(session.endProgress * 100)
              }));
            }
            return lines;
          }
        }
      },
      datalabels: {display: false}
    },
    scales: {
      x: {
        title: {
          display: true,
          text: this.t.translate('statsUser.bookCompletionTime.axisSession'),
          color: '#ffffff',
          font: {family: "'Inter', sans-serif", size: 12, weight: 'bold'}
        },
        ticks: {
          color: 'rgba(255, 255, 255, 0.8)',
          font: {family: "'Inter', sans-serif", size: 11},
          autoSkip: true,
          maxRotation: 0
        },
        grid: {color: 'rgba(255, 255, 255, 0.1)'},
        border: {display: false}
      },
      y: {
        beginAtZero: true,
        title: {
          display: true,
          text: this.t.translate('statsUser.bookCompletionTime.axisMinutes'),
          color: '#ffffff',
          font: {family: "'Inter', sans-serif", size: 12, weight: 'bold'}
        },
        ticks: {
          color: 'rgba(255, 255, 255, 0.8)',
          font: {family: "'Inter', sans-serif", size: 11}
        },
        grid: {color: 'rgba(255, 255, 255, 0.1)'},
        border: {display: false}
      }
    }
  };

  ngOnInit(): void {
    this.bookService.bookState$
      .pipe(
        filter(state => state.loaded),
        first(),
        catchError((error) => {
          console.error('Error processing completed books:', error);
          return EMPTY;
        }),
        takeUntil(this.destroy$)
      )
      .subscribe(state => this.loadCompletedBooks(state.books ?? []));
  }

  ngOnDestroy(): void {
    this.sessionSubscription?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  public onBookChange(): void {
    if (this.selectedBookId != null) {
      this.loadSessions(this.selectedBookId);
    }
  }

  private loadCompletedBooks(books: Book[]): void {
    this.bookOptions = books
      .filter(book => book.readStatus === ReadStatus.READ)
      .map(book => ({
        label: book.metadata?.title || book.fileName || this.t.translate('statsUser.bookCompletionTime.unknownBook') || 'Unknown Book',
        value: book.id,
        dateFinished: book.dateFinished
      }))
      .sort((a, b) => {
        const dateA = a.dateFinished ? new Date(a.dateFinished).getTime() : 0;
        const dateB = b.dateFinished ? new Date(b.dateFinished).getTime() : 0;
        return dateB - dateA || a.label.localeCompare(b.label);
      });

    this.booksLoaded = true;
    if (this.bookOptions.length > 0) {
      this.selectedBookId = this.bookOptions[0].value;
      this.loadSessions(this.selectedBookId);
    }
  }

  private loadSessions(bookId: number): void {
    this.sessionSubscription?.unsubscribe();
    this.sessions = [];
    this.totalSessions = 0;
    this.totalTime = '-';
    this.avgSession = '-';
    this.chartData = {labels: [], datasets: []};

    this.sessionSubscription = this.readingSessionService.getSessionsByBookId(bookId, 0, 9999)
      .pipe(
        takeUntil(this.destroy$),
        catchError((error) => {
          console.error('Error loading book reading sessions:', error);
          return EMPTY;
        })
      )
      .subscribe(response => this.processSessions(response.content ?? []));
  }

  private processSessions(sessions: ReadingSessionResponse[]): void {
    this.sessions = sessions
      .slice()
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

    if (this.sessions.length === 0) {
      this.totalSessions = 0;
      this.totalTime = '-';
      this.avgSession = '-';
      this.chartData = {labels: [], datasets: []};
      return;
    }

    const minutes = this.sessions.map(session => (session.durationSeconds ?? 0) / 60);
    const totalMinutes = minutes.reduce((sum, value) => sum + value, 0);

    this.totalSessions = this.sessions.length;
    this.totalTime = this.formatDuration(totalMinutes);
    this.avgSession = this.formatDuration(totalMinutes / this.sessions.length);

    this.chartData = {
      labels: this.sessions.map((_, index) =>
        this.t.translate('statsUser.bookCompletionTime.sessionNumber', {number: index + 1})
      ),
      datasets: [
        {
          label: this.t.translate('statsUser.bookCompletionTime.minutes'),
          data: minutes.map(value => Math.round(value * 10) / 10),
          backgroundColor: 'rgba(76, 175, 80, 0.7)',
          borderColor: '#4caf50',
          borderWidth: 1,
          borderRadius: 4
        }
      ]
    };
  }

  private formatDuration(minutes: number): string {
    const totalMinutes = Math.round(minutes);
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  }
}
