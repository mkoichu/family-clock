import { estimateCosts, UNMETERED } from '@family-clock/shared';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { relativeTime } from '../../i18n';
import { useNow } from '../../lib/useNow';
import { BigButton } from '../../ui/BigButton';
import { Card } from '../../ui/Card';
import { useAuth } from '../auth/useAuth';
import { DailyBars, HBars, usd } from './Charts';
import { useUsage } from './useUsage';

const TABS = ['overview', 'table', 'limits'] as const;
type Tab = (typeof TABS)[number];

/** Admin only: what the app's paid Google services cost, estimated from their usage. */
export function CostsPage() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/clock" replace />;
  return <Costs />;
}

function Costs() {
  const { t, i18n } = useTranslation();
  const { data, loading, failed, refresh } = useUsage();
  const now = useNow(60_000);
  const [tab, setTab] = useState<Tab>('overview');
  const report = useMemo(() => data && estimateCosts(data.usage, data.days), [data]);
  const num = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 2 });

  if (failed)
    return (
      <Card className="costs-page">
        <p className="lead">{t('costs.error')}</p>
        <BigButton icon="🔄" onClick={refresh}>
          {t('costs.retry')}
        </BigButton>
      </Card>
    );
  if (!report || !data)
    return (
      <p className="costs-page" role="status">
        {t('common.loading')}
      </p>
    );

  const last = report.daily.at(-1) ?? 0;
  const month = (report.total / report.days) * 30;
  const paying = report.lines.filter((l) => l.cost > 0).sort((a, b) => b.cost - a.cost);

  return (
    <div className="costs-page">
      <div className="costs-head">
        <div role="tablist" className="sub-tabs">
          {TABS.map((k) => (
            <button
              key={k}
              role="tab"
              type="button"
              id={`costs-tab-${k}`}
              aria-selected={tab === k}
              aria-controls={`costs-panel-${k}`}
              className={`sub-tab ${tab === k ? 'on' : ''}`}
              onClick={() => setTab(k)}
            >
              {t(`costs.tab.${k}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="icon-circle small"
          aria-label={t('costs.refresh')}
          title={t('costs.refresh')}
          disabled={loading}
          onClick={refresh}
        >
          🔄
        </button>
      </div>

      <section
        role="tabpanel"
        id={`costs-panel-${tab}`}
        aria-labelledby={`costs-tab-${tab}`}
        className="costs-panel"
      >
        {tab === 'overview' && (
          <>
            <div className="kpis">
              <div className="kpi">
                <span>{t('costs.last24h')}</span>
                <strong>{usd(last)}</strong>
              </div>
              <div className="kpi">
                <span>{t('costs.last30d')}</span>
                <strong>{usd(report.total)}</strong>
              </div>
              <div className="kpi">
                <span>{t('costs.perMonth')}</span>
                <strong>{usd(month)}</strong>
              </div>
            </div>
            <p className={report.total === 0 ? 'costs-ok' : 'muted'}>
              {report.total === 0
                ? t('costs.allFree')
                : t('costs.paying', {
                    names: paying
                      .slice(0, 3)
                      .map((l) => l.line.label)
                      .join(', '),
                  })}
            </p>
            <h3>{t('costs.daily')}</h3>
            <DailyBars
              values={report.daily}
              endMs={data.endMs}
              lang={i18n.language}
              label={t('costs.daily')}
            />
            {paying.length > 0 && (
              <>
                <h3>{t('costs.byService')}</h3>
                <HBars
                  full={report.byService[0]?.cost || 1}
                  rows={report.byService
                    .filter((s) => s.cost > 0)
                    .map((s) => ({ key: s.service, label: s.service, value: s.cost, text: usd(s.cost) }))}
                />
              </>
            )}
          </>
        )}

        {tab === 'table' && (
          <div className="table-wrap">
            <table className="costs-table">
              <thead>
                <tr>
                  <th>{t('costs.service')}</th>
                  <th>{t('costs.what')}</th>
                  <th>{t('costs.used')}</th>
                  <th>{t('costs.free')}</th>
                  <th>{t('costs.cost')}</th>
                </tr>
              </thead>
              <tbody>
                {[...report.lines]
                  .sort((a, b) => b.cost - a.cost)
                  .map((l) => (
                    <tr key={l.line.id} className={l.cost > 0 ? 'paying' : ''}>
                      <td>{l.line.service}</td>
                      <td>{l.line.label}</td>
                      <td>{l.measured ? `${num(l.total)} ${l.line.unit}` : t('costs.noData')}</td>
                      <td>
                        {num(l.line.free)} {l.line.unit}
                        {l.line.kind === 'flow' &&
                          `/${t(l.line.freePer === 'day' ? 'costs.perDay' : 'costs.perMonthShort')}`}
                      </td>
                      <td>{l.measured ? usd(l.cost) : '—'}</td>
                    </tr>
                  ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={4}>{t('costs.total30')}</th>
                  <th>{usd(report.total)}</th>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {tab === 'limits' && (
          <>
            <p className="muted">{t('costs.limitsHint')}</p>
            <HBars
              full={1}
              rows={report.lines
                .filter((l) => l.measured)
                .sort((a, b) => b.freeUsed - a.freeUsed)
                .map((l) => ({
                  key: l.line.id,
                  label:
                    l.line.label === l.line.service ? l.line.label : `${l.line.service} · ${l.line.label}`,
                  value: l.freeUsed,
                  text: `${Math.round(l.freeUsed * 100)}%`,
                  tone: l.freeUsed > 1 ? 'over' : l.freeUsed > 0.7 ? 'warn' : 'ok',
                }))}
            />
          </>
        )}
        <p className="muted costs-foot">
          {t('costs.estimate')}{' '}
          {t('costs.unmetered', { names: UNMETERED.map((k) => t(`costs.unm.${k}`)).join(', ') })}{' '}
          {t('costs.updated', { time: relativeTime(data.endMs, now) })}
        </p>
      </section>
    </div>
  );
}
