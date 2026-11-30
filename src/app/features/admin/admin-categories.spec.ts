import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { Toasts } from '../../core/notifications/toasts';
import { adminCategory } from '../../testing/admin-fixtures';
import { AdminCategories } from './admin-categories';

describe('AdminCategories', () => {
  let fixture: ComponentFixture<AdminCategories>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const TREE_URL = '/api/v1/admin/categories';
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (label: string, within: ParentNode = root) =>
    Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(label),
    );
  const toasts = () =>
    TestBed.inject(Toasts)
      .list()
      .map((toast) => toast.message);
  const phones = adminCategory({
    id: 2,
    parentId: 1,
    name: 'Phones',
    slug: 'phones',
    sortOrder: 20,
    liveListings: 7,
  });
  const tablets = adminCategory({
    id: 3,
    parentId: 1,
    name: 'Tablets',
    slug: 'tablets',
    sortOrder: 30,
    active: false,
    liveListings: 0,
  });
  const mobiles = (overrides = {}) =>
    adminCategory({
      id: 1,
      name: 'Mobiles',
      slug: 'mobiles',
      liveListings: 7,
      children: [phones, tablets],
      ...overrides,
    });
  const books = adminCategory({
    id: 4,
    name: 'Books',
    slug: 'books',
    sortOrder: 40,
    liveListings: 1,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminCategories],
      providers: [
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminCategories);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function load(tree = [mobiles(), books]): void {
    controller.expectOne(TREE_URL).flush(tree);
    fixture.detectChanges();
  }

  it('shows placeholders while the tree loads', () => {
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(TREE_URL).flush([]);
  });

  it('invites the first category when there are none', () => {
    load([]);

    expect(root.textContent).toContain('No categories yet');
  });

  it('shows the tree with each category, its address, how many live ads it holds and where it sits', () => {
    load();

    expect(text(root.querySelector('ul'))).toContain('Mobiles');
    const subs = root.querySelectorAll('ul ul > li');
    expect(subs).toHaveLength(2);
    expect(text(subs[0])).toContain('Phones');
    expect(text(subs[0])).toContain('phones');
    expect(text(subs[0])).toContain('7 live ads');
    expect(text(subs[0])).toContain('position 20');
    expect(text(root.querySelectorAll('ul > li')[subs.length + 1])).toContain('1 live ad');
  });

  it('marks a hidden category with a word, and offers to show it instead of hiding it', () => {
    load();

    const tabletsRow = root.querySelectorAll('ul ul > li')[1];
    expect(text(tabletsRow.querySelector('.badge-neutral'))).toBe('Hidden');
    expect(button('Show Tablets')).toBeDefined();
    expect(button('Hide Tablets')).toBeUndefined();
    expect(button('Hide Phones')).toBeDefined();
  });

  it('only a top-level category can have subcategories added', () => {
    load();

    expect(button('Add a subcategory to Mobiles')).toBeDefined();
    expect(button('Add a subcategory to Phones')).toBeUndefined();
  });

  describe('adding', () => {
    it('opens the form for a top-level category and closes it when cancelled', () => {
      load();

      button('Add a category')?.click();
      fixture.detectChanges();
      expect(text(root.querySelector('app-category-form [role="heading"]'))).toBe('Add a category');

      button('Cancel')?.click();
      fixture.detectChanges();
      expect(root.querySelector('app-category-form')).toBeNull();
    });

    it('puts the heading of the top-level form directly under the page heading, and those inside a row one level lower', () => {
      load();

      button('Add a category')?.click();
      button('Add a subcategory to Mobiles')?.click();
      fixture.detectChanges();
      expect(root.querySelectorAll('app-category-form')).toHaveLength(1); // one panel at a time

      expect(
        root.querySelector('app-category-form [role="heading"]')?.getAttribute('aria-level'),
      ).toBe('4');
      button('Cancel')?.click();
      button('Add a category')?.click();
      fixture.detectChanges();
      expect(
        root.querySelector('app-category-form [role="heading"]')?.getAttribute('aria-level'),
      ).toBe('3');
    });

    it('opens the form for a subcategory under its parent', () => {
      load();

      button('Add a subcategory to Mobiles')?.click();
      fixture.detectChanges();

      expect(text(root.querySelector('app-category-form [role="heading"]'))).toBe(
        'Add a subcategory to Mobiles',
      );
    });

    it('saves, says so, and shows the tree as it is afterwards', () => {
      load();
      button('Add a category')?.click();
      fixture.detectChanges();
      const name = root.querySelector<HTMLInputElement>('#category-new-root-name')!;
      name.value = 'Toys';
      name.dispatchEvent(new Event('input'));
      root
        .querySelector<HTMLFormElement>('app-category-form form')!
        .dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();

      controller.expectOne(TREE_URL).flush(adminCategory({ id: 9, name: 'Toys', slug: 'toys' }), {
        status: 201,
        statusText: 'Created',
      });
      fixture.detectChanges();
      controller
        .expectOne(TREE_URL)
        .flush([mobiles(), books, adminCategory({ id: 9, name: 'Toys', slug: 'toys' })]);
      fixture.detectChanges();

      expect(toasts()).toContain('Toys was saved.');
      expect(root.querySelector('app-category-form')).toBeNull();
      expect(text(root)).toContain('Toys');
    });
  });

  describe('editing', () => {
    it('opens the form for that category only', () => {
      load();

      button('Edit Phones')?.click();
      fixture.detectChanges();

      expect(root.querySelectorAll('app-category-form')).toHaveLength(1);
      expect(text(root.querySelector('app-category-form [role="heading"]'))).toBe('Edit Phones');
      expect((root.querySelector('#category-2-name') as HTMLInputElement).value).toBe('Phones');
    });

    it('keeps one panel open at a time', () => {
      load();
      button('Edit Phones')?.click();
      fixture.detectChanges();

      button('Edit Books')?.click();
      fixture.detectChanges();

      expect(root.querySelectorAll('app-category-form')).toHaveLength(1);
      expect(text(root.querySelector('app-category-form [role="heading"]'))).toBe('Edit Books');
    });
  });

  describe('hiding and showing', () => {
    it('asks first, and says how many live ads are affected and that subcategories go with it', () => {
      load();

      button('Hide Mobiles')?.click();
      fixture.detectChanges();

      const question = text(root.querySelector('[role="alertdialog"]'));
      expect(question).toContain('Hide Mobiles?');
      expect(question).toContain('Its 7 live ads stay where they are');
      expect(question).toContain('Its subcategories are hidden with it.');
    });

    it('uses the singular for one ad and has nothing to say about ads when there are none', () => {
      load([mobiles(), adminCategory({ id: 4, name: 'Books', liveListings: 0 })]);

      button('Hide Books')?.click();
      fixture.detectChanges();

      expect(text(root.querySelector('[role="alertdialog"]'))).toContain(
        'Nobody will be able to choose it for a new ad or browse it.',
      );
      expect(text(root.querySelector('[role="alertdialog"]'))).not.toContain('Its subcategories');
    });

    it('does nothing when cancelled', () => {
      load();
      button('Hide Phones')?.click();
      fixture.detectChanges();

      button('Cancel')?.click();
      fixture.detectChanges();

      expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    });

    it('hides once confirmed, says so, and shows the tree as it is now', () => {
      load();
      button('Hide Phones')?.click();
      fixture.detectChanges();

      button('Yes, hide it')?.click();
      const request = controller.expectOne(`${TREE_URL}/2/active`);
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ active: false });
      request.flush({ ...phones, active: false });
      controller
        .expectOne(TREE_URL)
        .flush([mobiles({ children: [{ ...phones, active: false }, tablets] }), books]);
      fixture.detectChanges();

      expect(toasts()).toContain('Phones is hidden.');
      expect(button('Show Phones')).toBeDefined();
    });

    it('sends the hiding once however often it is confirmed', () => {
      load();
      button('Hide Phones')?.click();
      fixture.detectChanges();

      button('Yes, hide it')?.click();
      button('Yes, hide it')?.click();

      controller.expectOne(`${TREE_URL}/2/active`).flush({ ...phones, active: false });
      controller.expectOne(TREE_URL).flush([mobiles(), books]);
    });

    it('shows a hidden category at once, without asking', () => {
      load();

      button('Show Tablets')?.click();
      const request = controller.expectOne(`${TREE_URL}/3/active`);
      expect(request.request.body).toEqual({ active: true });
      request.flush({ ...tablets, active: true });
      controller
        .expectOne(TREE_URL)
        .flush([mobiles({ children: [phones, { ...tablets, active: true }] }), books]);
      fixture.detectChanges();

      expect(toasts()).toContain('Tablets is shown again.');
      expect(button('Hide Tablets')).toBeDefined();
    });

    it('cannot show a subcategory while its top-level category is hidden, and says what to do first', () => {
      load([mobiles({ active: false, children: [{ ...phones, active: false }] })]);

      const show = button('Show Phones');
      expect(show?.disabled).toBe(true);
      expect(show?.getAttribute('aria-describedby')).toBe('parent-hidden-2');
      expect(text(root.querySelector('#parent-hidden-2'))).toBe(
        'Show Mobiles first: its subcategories are only reached through it.',
      );
      expect(text(root)).toContain('Parent hidden');
    });

    it('gives every hint its own id, so none is repeated', () => {
      load([
        mobiles({
          active: false,
          children: [
            { ...phones, active: false },
            { ...tablets, active: false },
          ],
        }),
      ]);

      const ids = Array.from(root.querySelectorAll('[id]')).map((element) => element.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('says why it failed and shows the tree as it is now', () => {
      load();
      button('Hide Phones')?.click();
      fixture.detectChanges();

      button('Yes, hide it')?.click();
      controller
        .expectOne(`${TREE_URL}/2/active`)
        .flush(
          { title: 'x', status: 404, detail: 'Category with id 2 was not found.' },
          { status: 404, statusText: 'x' },
        );
      controller.expectOne(TREE_URL).flush([books]);
      fixture.detectChanges();

      expect(toasts()).toContain('Category with id 2 was not found.');
      expect(root.querySelector('[role="alertdialog"]')).toBeNull();
      expect(button('Edit Phones')).toBeUndefined();
      expect(button('Edit Books')).toBeDefined();
    });
  });

  it('shows the reason and a way to try again when the tree cannot be loaded', () => {
    controller
      .expectOne(TREE_URL)
      .flush(
        { title: 'x', status: 503, detail: 'The service is busy.' },
        { status: 503, statusText: 'x' },
      );
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('The service is busy.');
    button('Try again')?.click();
    fixture.detectChanges();
    controller.expectOne(TREE_URL).flush([books]);
    fixture.detectChanges();

    expect(text(root)).toContain('Books');
  });
});
