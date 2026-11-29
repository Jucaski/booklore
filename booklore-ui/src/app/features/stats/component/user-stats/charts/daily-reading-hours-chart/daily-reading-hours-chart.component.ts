import {Component, inject, Input, OnDestroy, OnInit} from '@angular/core';
import {CommonModule} from '@angular/common';
import {BaseChartDirective} from 'ng2-charts';
import {Tooltip} from 'primeng/tooltip';
import {ChartConfiguration, ChartData} from 'chart.js';
import {EMPTY, Subject} from 'rxjs';
import {catchError, takeUntil} from 'rxjs/operators';
import {DailyReadingHoursResponse, UserStatsService} from '../../../../../settings/user-management/user-stats.service';
import {TranslocoDirective, TranslocoService} from '@jsverse/transloco';

interface BookReadingData {
  title: string;
  totalSeconds: number;
  byDay: Map<string, number>;
}

const BOOK_COLORS = [
  '#4caf50', '#2196f3', '#ff9800', '#e91e63', '#9c27b0',
  '#00bcd4', '#ff5722', '#8bc34a', '#3f51b5', '#ffc107',
  '#795548', '#607d8b', '#f44336', '#009688', '#cddc39'
];

const TOP_BOOK_LIMIT = 10;

@Component({
  selector: 'app-daily-reading-hours-chart',
  standalone: true,
  imports: [CommonModule, BaseChartDirective, Tooltip, TranslocoDirective],
  templateUrl: './daily-reading-hours-chart.component.html',
  styleUrls: ['./daily-reading-hours-chart.component.scss']
})
export class DailyReadingHoursChartComponent implements OnInit, OnDestroy {
  @Input() initialYear = new Date().getFullYear();

  private readonly userStatsService = inject(UserStatsService);
  private readonly t = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  public readonly chartType = 'bar' as const;
  public currentYear = new Date().getFullYear();
  public hasData = false;
  public totalHours = '-';
  public daysRead = 0;
  public booksRead = 0;

  public chartData: ChartData<'bar', number[], string> = {labels: [], datasets: []};

  private dayKeys: string[] = [];
  private dayLabels: string[] = [];
  private dayShortLabels: string[] = [];
  private dailyTotals: number[] = [];

  public readonly chartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {duration: 400},
    layout: {padding: {top: 10, right: 20}},
    interaction: {mode: 'index', intersect: false},
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: {
          color: 'rgba(255, 255, 255, 0.8)',
          font: {family: "'Inter', sans-serif", size: 11},
          boxWidth: 10,
          padding: 12
        }
      },
      tooltip: {
        enabled: true,
        backgroundColor: 'rgba(0, 0, 0, 0.9)',
        titleColor: '#ffffff',
        bodyColor: '#ffffff',
        cornerRadius: 6,
        padding: 10,
        filter: (item) => (item.parsed.y ?? 0) > 0,
        callbacks: {
          title: (items) => this.dayLabels[items[0]?.dataIndex ?? 0] ?? '',
          label: (ctx) =>
            `${ctx.dataset.label}: ${this.formatHours(ctx.parsed.y ?? 0)}`,
          footer: (items) => {
            const total = this.dailyTotals[items[0]?.dataIndex ?? 0] ?? 0;
            return this.t.translate('statsUser.dailyReadingHours.tooltipTotal', {
              hours: this.formatHours(total)
            });
          }
        }
      },
      datalabels: {display: false}
    },
    scales: {
      x: {
        stacked: true,
        grid: {color: 'rgba(255, 255, 255, 0.08)'},
        ticks: {
          color: 'rgba(255, 255, 255, 0.7)',
          font: {family: "'Inter', sans-serif", size: 10},
          autoSkip: true,
          maxTicksLimit: 14,
          maxRotation: 0
        },
        title: {
          display: true,
          text: this.t.translate('statsUser.dailyReadingHours.axisDay'),
          color: '#ffffff',
          font: {family: "'Inter', sans-serif", size: 12, weight: 'bold'}
        }
      },
      y: {
        stacked: true,
        beginAtZero: true,
        grid: {color: 'rgba(255, 255, 255, 0.08)'},
        ticks: {
          color: 'rgba(255, 255, 255, 0.7)',
          font: {family: "'Inter', sans-serif", size: 11},
          callback: (value) => `${value}h`
        },
        title: {
          display: true,
          text: this.t.translate('statsUser.dailyReadingHours.axisHours'),
          color: '#ffffff',
          font: {family: "'Inter', sans-serif", size: 12, weight: 'bold'}
        }
      }
    }
  };

  ngOnInit(): void {
    this.currentYear = this.initialYear;
    this.loadData(this.currentYear);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public changeYear(delta: number): void {
    this.currentYear += delta;
    this.loadData(this.currentYear);
  }

  private loadData(year: number): void {
    this.userStatsService.getDailyReadingHours(year)
      .pipe(
        takeUntil(this.destroy$),
        catchError((error) => {
          console.error('Error loading daily reading hours:', error);
          return EMPTY;
        })
      )
      .subscribe(data => this.processData(data, year));
  }

  private processData(data: DailyReadingHoursResponse[], year: number): void {
    this.buildDayRange(year);
    const byBook = new Map<number, BookReadingData>();

    for (const row of data) {
      const seconds = row.durationSeconds ?? 0;
      if (seconds <= 0) continue;
      const dayKey = row.date.substring(0, 10);
      let book = byBook.get(row.bookId);
      if (!book) {
        book = {
          title: row.bookTitle || this.t.translate('statsUser.dailyReadingHours.unknownBook'),
          totalSeconds: 0,
          byDay: new Map<string, number>()
        };
        byBook.set(row.bookId, book);
      }
      book.totalSeconds += seconds;
      book.byDay.set(dayKey, (book.byDay.get(dayKey) ?? 0) + seconds);
    }

    const books = Array.from(byBook.values())
      .filter(book => book.totalSeconds > 0)
      .sort((a, b) => b.totalSeconds - a.totalSeconds);

    if (books.length === 0) {
      this.hasData = false;
      this.totalHours = '-';
      this.daysRead = 0;
      this.booksRead = 0;
      this.dailyTotals = [];
      this.chartData = {labels: [], datasets: []};
      return;
    }

    const topBooks = books.slice(0, TOP_BOOK_LIMIT);
    const otherBooks = books.slice(TOP_BOOK_LIMIT);
    const datasets: ChartData<'bar', number[], string>['datasets'] = topBooks.map((book, index) => {
      const color = BOOK_COLORS[index % BOOK_COLORS.length];
      return {
        label: book.title,
        data: this.dayKeys.map(key => (book.byDay.get(key) ?? 0) / 3600),
        backgroundColor: color + 'CC',
        borderColor: color,
        borderWidth: 1,
        stack: 'reading-hours',
        borderRadius: 2
      };
    });

    if (otherBooks.length > 0) {
      const otherByDay = new Map<string, number>();
      for (const book of otherBooks) {
        book.byDay.forEach((seconds, key) => {
          otherByDay.set(key, (otherByDay.get(key) ?? 0) + seconds);
        });
      }
      datasets.push({
        label: this.t.translate('statsUser.dailyReadingHours.other'),
        data: this.dayKeys.map(key => (otherByDay.get(key) ?? 0) / 3600),
        backgroundColor: 'rgba(158, 158, 158, 0.7)',
        borderColor: '#9e9e9e',
        borderWidth: 1,
        stack: 'reading-hours',
        borderRadius: 2
      });
    }

    this.dailyTotals = this.dayKeys.map((_, dayIndex) =>
      datasets.reduce((sum, dataset) => sum + (dataset.data[dayIndex] ?? 0), 0)
    );
    this.totalHours = this.formatHours(books.reduce((sum, book) => sum + book.totalSeconds, 0) / 3600);
    this.daysRead = this.dayKeys.filter((_, dayIndex) => this.dailyTotals[dayIndex] > 0).length;
    this.booksRead = books.length;
    this.chartData = {labels: this.dayShortLabels, datasets};
    this.hasData = true;
  }

  private buildDayRange(year: number): void {
    const days: Date[] = [];
    const date = new Date(year, 0, 1);
    while (date.getFullYear() === year) {
      days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }

    this.dayKeys = days.map(day => this.dayKey(day));
    this.dayLabels = days.map(day =>
      day.toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'})
    );
    this.dayShortLabels = days.map(day =>
      day.toLocaleDateString(undefined, {month: 'short', day: 'numeric'})
    );
  }

  private dayKey(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  private formatHours(hours: number): string {
    const totalMinutes = Math.round(hours * 60);
    if (totalMinutes < 1) return this.t.translate('statsUser.dailyReadingHours.lessThanMinute');
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }
}
