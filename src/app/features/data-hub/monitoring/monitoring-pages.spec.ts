import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { PrototypeConfig } from '../../../core/state/prototype-config.service';
import { DataHubStore } from '../core/data-hub-store.service';
import { MonitoringPage } from './monitoring-page/monitoring-page';
import { PipelineMonitorPage } from './pipeline-monitor-page/pipeline-monitor-page';
import { MONITOR_INTERACTIONS_KEY } from './shared/monitor-interactions.service';
import { TableMonitorPage } from './table-monitor-page/table-monitor-page';

async function setup(): Promise<void> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  await TestBed.inject(DataHubStore).load();
}

let detect: () => void = () => undefined;

function render<T>(type: Type<T>): HTMLElement {
  const fixture = TestBed.createComponent(type);
  detect = () => fixture.detectChanges();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('MonitoringPage', () => {
  beforeEach(setup);

  it('renders the heading and the sub-navigation', () => {
    const el = render(MonitoringPage);
    expect(el.querySelector('h2')?.textContent).toContain('Monitoring');
    const links = [...el.querySelectorAll('nav a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/hub/monitoring/pipelines', '/hub/monitoring/tables']);
  });
});

describe('PipelineMonitorPage', () => {
  beforeEach(async () => {
    globalThis.localStorage?.removeItem(MONITOR_INTERACTIONS_KEY);
    await setup();
  });

  it('lists pipelines with status badges, product links and sortable headers', () => {
    const el = render(PipelineMonitorPage);
    const rows = el.querySelectorAll('tbody tr');
    expect(rows.length).toBe(10);
    expect(el.querySelector('tbody a')?.getAttribute('href')).toMatch(/^\/hub\/data-products\//);
    expect(el.querySelector('th[aria-sort="ascending"]')?.textContent).toContain('Status');
    expect(el.querySelector('caption')).not.toBeNull();
  });

  it('expands a row into its run history', () => {
    const el = render(PipelineMonitorPage);
    const toggle = el.querySelector<HTMLButtonElement>('button.expander');
    toggle?.click();
    detect();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('tr.expanded app-dh-run-history table')).not.toBeNull();
  });

  it('shows no-results with a clear button, and clears', () => {
    const el = render(PipelineMonitorPage);
    const search = el.querySelector<HTMLInputElement>('input[type="search"]');
    if (!search) throw new Error('no search');
    search.value = 'zzz-nothing-matches';
    search.dispatchEvent(new Event('input'));
    detect();
    expect(el.textContent).toContain('No pipelines match');
    [...el.querySelectorAll<HTMLButtonElement>('app-state-panel button')].find((b) => b.textContent?.includes('Clear filters'))?.click();
    detect();
    expect(el.querySelectorAll('tbody tr').length).toBe(10);
  });

  it('opens a labelled modal details sheet and closes it on Escape', () => {
    const el = render(PipelineMonitorPage);
    const details = [...el.querySelectorAll<HTMLButtonElement>('tbody button')].find((b) => b.textContent?.includes('Details'));
    details?.focus();
    details?.click();
    detect();
    const dialog = el.querySelector('dialog');
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    const labelId = dialog?.getAttribute('aria-labelledby') ?? '';
    expect(el.querySelector(`#${labelId}`)?.textContent?.length).toBeGreaterThan(0);
    dialog?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    detect();
    expect(el.querySelector('dialog')).toBeNull();
  });

  it('shows the empty state when the estate is empty', () => {
    TestBed.inject(PrototypeConfig).demo.set('empty');
    const el = render(PipelineMonitorPage);
    expect(el.querySelector('app-state-panel')?.textContent).toContain('No pipelines to monitor yet');
  });
});

describe('TableMonitorPage', () => {
  beforeEach(setup);

  it('lists tables with freshness and load status as text, not colour alone', () => {
    const el = render(TableMonitorPage);
    expect(el.querySelectorAll('tbody tr').length).toBe(15);
    const first = el.querySelector('tbody tr');
    expect(first?.textContent).toMatch(/Within SLA|Due soon|SLA exceeded/);
    expect(first?.textContent).toMatch(/Succeeded|Failed/);
    expect(el.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toContain('loads');
  });

  it('filters to SLA-exceeded tables', () => {
    const el = render(TableMonitorPage);
    [...el.querySelectorAll<HTMLButtonElement>('fieldset button')].find((b) => b.textContent?.includes('SLA exceeded'))?.click();
    detect();
    const rows = [...el.querySelectorAll('tbody tr')];
    expect(rows.every((r) => r.textContent?.includes('SLA exceeded'))).toBe(true);
  });

  it('shows the empty state when the estate is empty', () => {
    TestBed.inject(PrototypeConfig).demo.set('empty');
    const el = render(TableMonitorPage);
    expect(el.querySelector('app-state-panel')?.textContent).toContain('No tables to monitor yet');
  });
});
