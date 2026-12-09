import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { PrototypeConfig } from '../../../../core/state/prototype-config.service';
import { DataHubStore } from '../../core/data-hub-store.service';
import { HomePage } from './home-page';

async function render(): Promise<{ el: HTMLElement; detect: () => Promise<void> }> {
  const fixture = TestBed.createComponent(HomePage);
  const detect = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await detect();
  return { el: fixture.nativeElement as HTMLElement, detect };
}

describe('HomePage', () => {
  beforeEach(async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', component: HomePage }])] });
    await TestBed.inject(DataHubStore).load();
  });

  it('shows the estate band and one card per domain, weakest first', async () => {
    const { el } = await render();
    expect(el.querySelector('h2')?.textContent).toContain('Estate overview');
    expect(el.querySelector('[data-testid="dh-estate-score"]')?.textContent).toMatch(/^\d{1,3}\.\d%$/);
    const store = TestBed.inject(DataHubStore);
    const cards = el.querySelectorAll('[data-testid^="dh-domain-card-"]');
    expect(cards.length).toBe(store.domains().length);
    const scores = [...cards].map((c) => parseFloat(c.querySelector('.figure')?.textContent ?? 'NaN')).filter((n) => !isNaN(n));
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect(el.querySelector('[data-testid="dh-domain-panel"]')).toBeNull();
  });

  it('opens a domain panel from its card, with product links and a sortable table', async () => {
    const { el, detect } = await render();
    const toggle = el.querySelector<HTMLButtonElement>('[data-testid^="dh-domain-card-"] button[aria-expanded]')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    await detect();
    expect(TestBed.inject(Router).url).toContain('domain=');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const panel = el.querySelector('[data-testid="dh-domain-panel"]')!;
    expect(panel).not.toBeNull();
    expect(panel.querySelector('tbody a')?.getAttribute('href')).toMatch(/^\/hub\/data-products\//);
    expect(panel.querySelector('th[aria-sort="ascending"]')?.textContent).toContain('Score');
    panel.querySelector<HTMLButtonElement>('th[aria-sort] button')!.click();
    await detect();
    expect(panel.querySelector('th[aria-sort="descending"]')?.textContent).toContain('Score');
  });

  it('shows an empty state when there are no products', async () => {
    TestBed.inject(PrototypeConfig).demo.set('empty');
    const { el } = await render();
    expect(el.textContent).toContain('No data products to show yet');
    expect(el.querySelector('[data-testid="dh-estate-band"]')).toBeNull();
  });
});
