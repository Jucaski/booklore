import {Component, DestroyRef, inject, OnInit} from '@angular/core';
import {DynamicDialogConfig, DynamicDialogRef} from 'primeng/dynamicdialog';
import {FormsModule} from '@angular/forms';
import {Button} from 'primeng/button';
import {InputText} from 'primeng/inputtext';
import {Tooltip} from 'primeng/tooltip';
import {Select} from 'primeng/select';
import {Textarea} from 'primeng/textarea';
import {InputNumber} from 'primeng/inputnumber';
import {AutoComplete, AutoCompleteCompleteEvent} from 'primeng/autocomplete';
import {BookService} from '../../service/book.service';
import {LibraryService} from '../../service/library.service';
import {Library} from '../../model/library.model';
import {BookMetadata, CreatePhysicalBookRequest} from '../../model/book.model';
import {BookMetadataService} from '../../service/book-metadata.service';
import {AppSettingsService} from '../../../../shared/service/app-settings.service';
import {Subject} from 'rxjs';
import {filter, take, takeUntil} from 'rxjs/operators';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TranslocoDirective} from '@jsverse/transloco';

@Component({
  selector: 'app-add-physical-book-dialog',
  standalone: true,
  templateUrl: './add-physical-book-dialog.component.html',
  imports: [
    FormsModule,
    Button,
    InputText,
    Tooltip,
    Select,
    Textarea,
    InputNumber,
    AutoComplete,
    TranslocoDirective
  ],
  styleUrl: './add-physical-book-dialog.component.scss',
})
export class AddPhysicalBookDialogComponent implements OnInit {
  private dynamicDialogRef = inject(DynamicDialogRef);
  private dialogConfig = inject(DynamicDialogConfig);
  private bookService = inject(BookService);
  private libraryService = inject(LibraryService);
  private destroyRef = inject(DestroyRef);
  private bookMetadataService = inject(BookMetadataService);
  private appSettingsService = inject(AppSettingsService);
  private cancelSearch$ = new Subject<void>();

  // Metadata lookup (by ISBN or title)
  lookupQuery: string = '';
  providers: string[] = [];
  searching: boolean = false;
  searched: boolean = false;
  results: BookMetadata[] = [];
  selectedResult: BookMetadata | null = null;
  private lookupIsbn: string | null = null;

  libraries: Library[] = [];
  selectedLibraryId: number | null = null;
  title: string = '';
  isbn: string = '';
  authors: string[] = [];
  description: string = '';
  publisher: string = '';
  publishedDate: string = '';
  language: string = '';
  pageCount: number | null = null;
  categories: string[] = [];
  subtitle: string = '';
  seriesName: string = '';
  seriesNumber: number | null = null;
  thumbnailUrl: string = '';
  coverLoadFailed: boolean = false;

  allAuthors: string[] = [];
  allCategories: string[] = [];
  filteredAuthors: string[] = [];
  filteredCategories: string[] = [];

  isLoading: boolean = false;

  ngOnInit(): void {
    this.libraryService.libraryState$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(state => {
        if (state.loaded && state.libraries) {
          this.libraries = state.libraries;
          if (this.dialogConfig.data?.libraryId) {
            this.selectedLibraryId = this.dialogConfig.data.libraryId;
          } else if (this.libraries.length > 0 && this.libraries[0].id !== undefined) {
            this.selectedLibraryId = this.libraries[0].id;
          }
        }
      });
    this.prepareAutoComplete();
    this.loadProviders();
    this.destroyRef.onDestroy(() => {
      this.cancelSearch$.next();
      this.cancelSearch$.complete();
    });
  }

  private loadProviders(): void {
    this.appSettingsService.appSettings$
      .pipe(filter(settings => !!settings), takeUntilDestroyed(this.destroyRef))
      .subscribe(settings => {
        const providerSettings = settings!.metadataProviderSettings ?? {};
        this.providers = Object.entries(providerSettings)
          .filter(([_, value]) => !!value && typeof value === 'object' && 'enabled' in value && (value as { enabled: boolean }).enabled)
          .map(([key]) => key.charAt(0).toUpperCase() + key.slice(1))
          // Audiobook-only provider: not useful for a printed book
          .filter(provider => provider !== 'Audible');
      });
  }

  private static normalizeIsbn(value: string): string | null {
    const cleaned = value.replace(/[\s-]/g, '').toUpperCase();
    return /^(\d{9}[\dX]|\d{13})$/.test(cleaned) ? cleaned : null;
  }

  canSearch(): boolean {
    return !!this.lookupQuery.trim() && this.providers.length > 0 && !this.searching;
  }

  searchMetadata(): void {
    const query = this.lookupQuery.trim();
    if (!query || this.providers.length === 0) return;

    const isbn = AddPhysicalBookDialogComponent.normalizeIsbn(query);
    this.lookupIsbn = isbn;
    if (isbn) {
      this.isbn = isbn;
    }

    this.cancelSearch$.next();
    this.results = [];
    this.selectedResult = null;
    this.searching = true;
    this.searched = true;

    this.bookMetadataService.searchMetadata({
      providers: this.providers,
      isbn: isbn ?? '',
      title: isbn ? '' : query,
      author: ''
    })
      .pipe(takeUntil(this.cancelSearch$))
      .subscribe({
        next: (metadata) => {
          this.results = this.sortResults([...this.results, metadata]);
        },
        error: () => {
          this.searching = false;
        },
        complete: () => {
          this.searching = false;
        }
      });
  }

  /** Exact ISBN matches first, then results that have a cover and a page count. */
  private sortResults(results: BookMetadata[]): BookMetadata[] {
    const score = (m: BookMetadata) =>
      (this.lookupIsbn && (m.isbn13 === this.lookupIsbn || m.isbn10 === this.lookupIsbn) ? 4 : 0)
      + (m.thumbnailUrl ? 2 : 0)
      + (m.pageCount ? 1 : 0);
    return results
      .map((m, index) => ({m, index}))
      .sort((a, b) => score(b.m) - score(a.m) || a.index - b.index)
      .map(entry => entry.m);
  }

  applyResult(result: BookMetadata): void {
    this.selectedResult = result;
    this.title = result.title ?? this.title;
    this.subtitle = result.subtitle ?? '';
    if (result.authors?.length) this.authors = [...result.authors];
    if (result.categories?.length) this.categories = [...result.categories];
    this.description = result.description ?? this.description;
    this.publisher = result.publisher ?? this.publisher;
    this.publishedDate = result.publishedDate ?? this.publishedDate;
    this.language = result.language ?? this.language;
    this.pageCount = result.pageCount ?? this.pageCount;
    this.seriesName = result.seriesName ?? '';
    this.seriesNumber = result.seriesNumber ?? null;
    this.isbn = result.isbn13 ?? result.isbn10 ?? this.isbn;
    if (result.thumbnailUrl) {
      this.setThumbnailUrl(result.thumbnailUrl);
    }
  }

  setThumbnailUrl(url: string): void {
    this.thumbnailUrl = url;
    this.coverLoadFailed = false;
  }

  resultYear(result: BookMetadata): string {
    return result.publishedDate ? result.publishedDate.substring(0, 4) : '';
  }

  private prepareAutoComplete(): void {
    this.bookService.bookState$
      .pipe(
        filter((bookState) => bookState.loaded),
        take(1)
      )
      .subscribe((bookState) => {
        const authors = new Set<string>();
        const categories = new Set<string>();

        (bookState.books ?? []).forEach((book) => {
          book.metadata?.authors?.forEach((author) => authors.add(author));
          book.metadata?.categories?.forEach((category) => categories.add(category));
        });

        this.allAuthors = Array.from(authors);
        this.allCategories = Array.from(categories);
      });
  }

  filterAuthors(event: AutoCompleteCompleteEvent): void {
    const query = event.query.toLowerCase();
    this.filteredAuthors = this.allAuthors.filter((author) =>
      author.toLowerCase().includes(query)
    );
  }

  filterCategories(event: AutoCompleteCompleteEvent): void {
    const query = event.query.toLowerCase();
    this.filteredCategories = this.allCategories.filter((category) =>
      category.toLowerCase().includes(query)
    );
  }

  onAutoCompleteKeyUp(fieldName: 'authors' | 'categories', event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      const input = event.target as HTMLInputElement;
      const value = input.value?.trim();
      if (value) {
        const values = this[fieldName];
        if (!values.includes(value)) {
          this[fieldName] = [...values, value];
        }
        input.value = '';
      }
    }
  }

  onAutoCompleteSelect(fieldName: 'authors' | 'categories', event: { value: string, originalEvent: Event }): void {
    const values = this[fieldName];
    if (!values.includes(event.value)) {
      this[fieldName] = [...values, event.value];
    }
    (event.originalEvent.target as HTMLInputElement).value = '';
  }

  cancel(): void {
    this.dynamicDialogRef.close();
  }

  canCreate(): boolean {
    return !!this.selectedLibraryId && !!this.title.trim() && !!this.pageCount && this.pageCount > 0;
  }

  createBook(): void {
    if (!this.canCreate() || this.isLoading) return;

    this.isLoading = true;

    const request: CreatePhysicalBookRequest = {
      libraryId: this.selectedLibraryId!,
      title: this.title.trim() || undefined,
      isbn: this.isbn.trim() || undefined,
      authors: this.authors.length > 0 ? this.authors : undefined,
      description: this.description.trim() || undefined,
      publisher: this.publisher.trim() || undefined,
      publishedDate: this.publishedDate.trim() || undefined,
      language: this.language.trim() || undefined,
      pageCount: this.pageCount ?? undefined,
      categories: this.categories.length > 0 ? this.categories : undefined,
      subtitle: this.subtitle.trim() || undefined,
      seriesName: this.seriesName.trim() || undefined,
      seriesNumber: this.seriesNumber ?? undefined,
      thumbnailUrl: this.thumbnailUrl.trim() || undefined
    };

    this.bookService.createPhysicalBook(request).subscribe({
      next: (book) => {
        this.isLoading = false;
        this.dynamicDialogRef.close(book);
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }
}
