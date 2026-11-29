import {Component, inject, Input, OnDestroy, OnInit} from '@angular/core';
import {CommonModule} from '@angular/common';
import {BaseChartDirective} from 'ng2-charts';
import {Tooltip} from 'primeng/tooltip';
import {ChartConfiguration, ChartData} from 'chart.js';
import {forkJoin, of, Subject} from 'rxjs';
import {catchError, takeUntil} from 'rxjs/operators';
import {DailyReadingHoursResponse, UserStatsService} from '../../../../../settings/user-management/user-stats.service';
import {TranslocoDirective, TranslocoService} from '@jsverse/transloco';

const MONTH_COLORS = [
  '#4caf50', '#26a69a', '#2196f3', '#5c6bc0', '#7e57c2', '#ab47bc',
  '#ec407a', '#ef5350', '#ff7043', '#ffa726', '#d4e157', '#9ccc65'
];

@Component({
  selector: 'app-monthly-reading-hours-chart',
  standalone: true,
  imports: [CommonModule, BaseChartDirective, Tooltip, TranslocoDirective],
  templateUrl: './monthly-reading-hours-chart.component.html',
  styleUrls: ['./monthly-reading-hours-chart.component.scss']
})
export class MonthlyReadingHoursChartComponent implements OnInit, OnDestroy {
  @Input() initialYear = new Date().getFullYear();

  private readonly userStatsService = inject(UserStatsService);
  private readonly t = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  public readonly chartType = 'bar' as const;
  public currentYear = new Date().getFullYear();
  public hasData = false;
  public totalHours = '-';
  public bestMonth = '-';
  public monthsRead = 0;

  public chartData: ChartData<'bar', number[], string> = {labels: [], datasets: []};

  private completedBooksByMonth = new Array<number>(12).fill(0);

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
            return this.monthLabel(index);
          },
          label: (ctx) => [
            this.t.translate('statsUser.monthlyReadingHours.tooltipHours', {
              hours: this.formatHours(ctx.parsed.y ?? 0)
            }),
            this.t.translate('statsUser.monthlyReadingHours.tooltipCompleted', {
              count: this.completedBooksByMonth[ctx.dataIndex] ?? 0
            })
          ]
        }
      },
      datalabels: {display: false}
    },
    scales: {
      x: {
        grid: {display: false},
        ticks: {
          color: 'rgba(255, 255, 255, 0.7)',
          font: {family: "'Inter', sans-serif", size: 11}
        },
        title: {
          display: true,
          text: this.t.translate('statsUser.monthlyReadingHours.axisMonth'),
          color: '#ffffff',
          font: {family: "'Inter', sans-serif", size: 12, weight: 'bold'}
        }
      },
      y: {
        beginAtZero: true,
        grid: {color: 'rgba(255, 255, 255, 0.08)'},
        ticks: {
          color: 'rgba(255, 255, 255, 0.7)',
          font: {family: "'Inter', sans-serif", size: 11},
          callback: (value) => `${value}h`
        },
        title: {
          display: true,
          text: this.t.translate('statsUser.monthlyReadingHours.axisHours'),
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
    forkJoin({
      hours: this.userStatsService.getDailyReadingHours(year).pipe(
        catchError((error) => {
          console.error('Error loading monthly reading hours:', error);
          return of([]);
        })
      ),
      completed: this.userStatsService.getCompletionTimelineForYear(year).pipe(
        catchError((error) => {
          console.error('Error loading completed books for the month:', error);
          return of([]);
        })
      )
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe(({hours, completed}) => {
        this.completedBooksByMonth = new Array<number>(12).fill(0);
        for (const month of completed) {
          if (month.month >= 1 && month.month <= 12) {
            this.completedBooksByMonth[month.month - 1] = month.finishedBooks ?? 0;
          }
        }
        this.processData(hours, year);
      });
  }

  private processData(data: DailyReadingHoursResponse[], year: number): void {
    const monthSeconds = new Array<number>(12).fill(0);

    for (const row of data) {
      const seconds = row.durationSeconds ?? 0;
      if (seconds <= 0) continue;
      const month = Number(row.date.substring(5, 7)) - 1;
      if (month >= 0 && month < 12) {
        monthSeconds[month] += seconds;
      }
    }

    const totalSeconds = monthSeconds.reduce((sum, value) => sum + value, 0);
    if (totalSeconds <= 0) {
      this.hasData = false;
      this.totalHours = '-';
      this.bestMonth = '-';
      this.monthsRead = 0;
      this.chartData = {labels: [], datasets: []};
      return;
    }

    this.monthsRead = monthSeconds.filter(value => value > 0).length;
    const bestIndex = monthSeconds.indexOf(Math.max(...monthSeconds));
    this.bestMonth = this.monthLabel(bestIndex, year);
    this.totalHours = this.formatHours(totalSeconds / 3600);
    this.hasData = true;

    this.chartData = {
      labels: Array.from({length: 12}, (_, month) => this.monthLabel(month, year, true)),
      datasets: [
        {
          label: this.t.translate('statsUser.monthlyReadingHours.hours'),
          data: monthSeconds.map(value => value / 3600),
          backgroundColor: MONTH_COLORS.map(color => color + 'CC'),
          borderColor: MONTH_COLORS,
          borderWidth: 1,
          borderRadius: 4
        }
      ]
    };
  }

  private monthLabel(month: number, year = this.currentYear, short = false): string {
    return new Date(year, month, 1).toLocaleDateString(undefined, {
      month: short ? 'short' : 'long',
      year: short ? undefined : 'numeric'
    });
  }

  private formatHours(hours: number): string {
    const totalMinutes = Math.round(hours * 60);
    if (totalMinutes < 1) return this.t.translate('statsUser.monthlyReadingHours.lessThanMinute');
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }
}
