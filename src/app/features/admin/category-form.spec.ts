import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { AdminCategory } from '../../core/models/admin';
import { adminCategory } from '../../testing/admin-fixtures';
import { CategoryForm } from './category-form';

describe('CategoryForm', () => {
  let fixture: ComponentFixture<CategoryForm>;
  let controller: HttpTestingController;
  let root: HTMLElement;
  let saved: AdminCategory[];
  let cancelled: number;

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const field = (name: string, owner = 'new-root') =>
    root.querySelector<HTMLInputElement>(`#category-${owner}-${name}`)!;

  beforeEach(async () => {
    saved = [];
    cancelled = 0;
    await TestBed.configureTestingModule({
      imports: [CategoryForm],
      providers: [
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  function create(
    inputs: { parent?: AdminCategory | null; category?: AdminCategory | null } = {},
  ): void {
    fixture = TestBed.createComponent(CategoryForm);
    if (inputs.parent !== undefined) {
      fixture.componentRef.setInput('parent', inputs.parent);
    }
    if (inputs.category !== undefined) {
      fixture.componentRef.setInput('category', inputs.category);
    }
    fixture.componentInstance.saved.subscribe((category) => saved.push(category));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  const submit = () => {
    root
      .querySelector<HTMLFormElement>('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  };

  describe('adding a top-level category', () => {
    beforeEach(() => create());

    it('says what it is for and labels every field', () => {
      expect(text(root.querySelector('[role="heading"]'))).toBe('Add a category');
      for (const [name, label] of [
        ['name', 'Name'],
        ['slug', 'Address'],
        ['sortOrder', 'Position'],
        ['icon', 'Icon'],
        ['description', 'Description'],
      ]) {
        expect(text(root.querySelector(`label[for="category-new-root-${name}"]`))).toBe(label);
      }
      expect(text(root.querySelector('#category-new-root-slug-hint'))).toBe(
        'Left empty, it is made from the name.',
      );
      expect(text(root.querySelector('#category-new-root-sortOrder-hint'))).toBe(
        'Lowest comes first. Left empty, it goes last.',
      );
    });

    it('has its heading at the level the page gives it, 4 by default', () => {
      expect(root.querySelector('[role="heading"]')?.getAttribute('aria-level')).toBe('4');

      fixture.componentRef.setInput('headingLevel', 3);
      fixture.detectChanges();

      expect(root.querySelector('[role="heading"]')?.getAttribute('aria-level')).toBe('3');
    });

    it('puts the cursor in the first field', async () => {
      await fixture.whenStable();

      expect(document.activeElement).toBe(field('name'));
    });

    it('refuses an empty name and says so next to the field, with the focus on it', () => {
      submit();

      controller.expectNone('/api/v1/admin/categories');
      expect(text(root.querySelector('#category-new-root-name-error'))).toBe('Enter a name.');
      expect(field('name').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(field('name'));
    });

    it('refuses a name that is too short, an address that is not one, and a position below zero', () => {
      type(field('name'), 'x');
      type(field('slug'), 'Not A Slug');
      type(field('sortOrder'), '-1');

      submit();

      controller.expectNone('/api/v1/admin/categories');
      expect(text(root.querySelector('#category-new-root-name-error'))).toBe(
        'Use at least 2 characters.',
      );
      expect(text(root.querySelector('#category-new-root-slug-error'))).toBe(
        'Use lower-case letters, digits and single hyphens, like toys-games.',
      );
      expect(text(root.querySelector('#category-new-root-sortOrder-error'))).toBe(
        'Enter 0 or more.',
      );
    });

    it('refuses a position that is too large', () => {
      type(field('name'), 'Toys');
      type(field('sortOrder'), '100001');

      submit();

      expect(text(root.querySelector('#category-new-root-sortOrder-error'))).toBe(
        'Use at most 100000.',
      );
    });

    it('sends only the name when nothing else is filled in, and tells the page what was saved', () => {
      type(field('name'), '  Toys & Games  ');

      submit();
      expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.textContent).toContain(
        'Saving…',
      );
      const request = controller.expectOne('/api/v1/admin/categories');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({
        parentId: null,
        name: 'Toys & Games',
        slug: null,
        icon: null,
        description: null,
        sortOrder: null,
      });
      const created = adminCategory({ id: 20, name: 'Toys & Games', slug: 'toys-games' });
      request.flush(created);

      expect(saved).toEqual([created]);
    });

    it('sends everything that was filled in, with the position as a number', () => {
      type(field('name'), 'Toys');
      type(field('slug'), 'toys-and-games');
      type(field('icon'), 'gamepad');
      type(field('description'), 'Things to play with');
      type(field('sortOrder'), '5');

      submit();

      expect(controller.expectOne('/api/v1/admin/categories').request.body).toEqual({
        parentId: null,
        name: 'Toys',
        slug: 'toys-and-games',
        icon: 'gamepad',
        description: 'Things to play with',
        sortOrder: 5,
      });
    });

    it('sends once however often it is submitted', () => {
      type(field('name'), 'Toys');

      submit();
      submit();

      controller.expectOne('/api/v1/admin/categories').flush(adminCategory());
    });

    it('puts the name conflict next to the name', () => {
      type(field('name'), 'Toys');

      submit();
      controller
        .expectOne('/api/v1/admin/categories')
        .flush(
          { title: 'x', status: 409, detail: 'A category with this name already exists here.' },
          { status: 409, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(text(root.querySelector('#category-new-root-name-error'))).toBe(
        'A category with this name already exists here.',
      );
      expect(saved).toEqual([]);
    });

    it("puts the server's field errors next to their fields", () => {
      type(field('name'), 'Toys');
      type(field('slug'), 'mobiles-tablets');

      submit();
      controller.expectOne('/api/v1/admin/categories').flush(
        {
          title: 'x',
          status: 400,
          detail: 'bad',
          errors: [{ field: 'slug', message: 'This address is already used by another category.' }],
        },
        { status: 400, statusText: 'x' },
      );
      fixture.detectChanges();

      expect(text(root.querySelector('#category-new-root-slug-error'))).toBe(
        'This address is already used by another category.',
      );
    });

    it('shows any other failure in an alert and lets the person try again', () => {
      type(field('name'), 'Toys');

      submit();
      controller
        .expectOne('/api/v1/admin/categories')
        .flush(
          { title: 'x', status: 503, detail: 'The service is busy.' },
          { status: 503, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(text(root.querySelector('[role="alert"]'))).toBe('The service is busy.');
      expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
    });

    it('tells the page when it is cancelled and sends nothing', () => {
      root.querySelector<HTMLButtonElement>('button[type="button"]')?.click();

      expect(cancelled).toBe(1);
      controller.expectNone('/api/v1/admin/categories');
    });
  });

  describe('adding a subcategory', () => {
    it('names its parent and sends the parent with it', () => {
      create({ parent: adminCategory({ id: 3, name: 'Vehicles' }) });

      expect(text(root.querySelector('[role="heading"]'))).toBe('Add a subcategory to Vehicles');
      type(field('name', 'new-3'), 'Cars');
      submit();

      expect(controller.expectOne('/api/v1/admin/categories').request.body).toMatchObject({
        parentId: 3,
        name: 'Cars',
      });
    });
  });

  describe('editing', () => {
    const phones = adminCategory({
      id: 7,
      parentId: 1,
      name: 'Phones',
      slug: 'phones',
      icon: null,
      description: null,
      sortOrder: 20,
    });

    it('shows the category as it is and keeps the address and position hints for editing', () => {
      create({ category: phones });

      expect(text(root.querySelector('[role="heading"]'))).toBe('Edit Phones');
      expect(field('name', '7').value).toBe('Phones');
      expect(field('slug', '7').value).toBe('phones');
      expect(field('sortOrder', '7').value).toBe('20');
      expect(field('icon', '7').value).toBe('');
      expect(text(root.querySelector('#category-7-slug-hint'))).toBe(
        'Part of the web address, like toys-games.',
      );
      expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.textContent).toContain(
        'Save changes',
      );
    });

    it('keeps its parent and sends the changes', () => {
      create({ category: phones });
      type(field('name', '7'), 'Mobile phones');
      type(field('icon', '7'), 'phone');

      submit();

      const request = controller.expectOne('/api/v1/admin/categories/7');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({
        parentId: 1,
        name: 'Mobile phones',
        slug: 'phones',
        icon: 'phone',
        description: null,
        sortOrder: 20,
      });
      request.flush({ ...phones, name: 'Mobile phones' });

      expect(saved[0].name).toBe('Mobile phones');
    });

    it('can clear an optional field', () => {
      create({ category: adminCategory({ id: 8, icon: 'tv', description: 'Screens' }) });
      type(field('icon', '8'), '');
      type(field('description', '8'), '   ');

      submit();

      expect(controller.expectOne('/api/v1/admin/categories/8').request.body).toMatchObject({
        icon: null,
        description: null,
      });
    });
  });
});
