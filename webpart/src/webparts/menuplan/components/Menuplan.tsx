import * as React from 'react';
import {
  DefaultButton,
  Icon,
  Link,
  MessageBar,
  MessageBarType,
  Pivot,
  PivotItem,
  Spinner,
  SpinnerSize
} from '@fluentui/react';
import * as strings from 'MenuplanWebPartStrings';

import styles from './Menuplan.module.scss';
import { IMenuplanProps } from './IMenuplanProps';
import { IMenuDay, IMenuItem, IMenuPrice, IMenuplanResponse, IMenuWeek } from '../models/IMenuplan';
import { addDays, getIsoWeek, isSameDay, parseIsoDate, startOfIsoWeek } from '../services/dateUtils';

interface IState {
  loading: boolean;
  error?: string;
  data?: IMenuplanResponse;
}

function findWeek(weeks: IMenuWeek[], date: Date): IMenuWeek | undefined {
  const { year, week } = getIsoWeek(date);
  return weeks.find((w) => w.year === year && w.week === week);
}

function formatPrice(price: IMenuPrice, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: price.currency || 'CHF',
      minimumFractionDigits: 2
    }).format(price.amount);
  } catch {
    return `${price.currency || 'CHF'} ${price.amount.toFixed(2)}`;
  }
}

function formatDay(date: Date, locale: string): { weekday: string; date: string } {
  try {
    return {
      weekday: new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(date),
      date: new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
    };
  } catch {
    return { weekday: '', date: date.toDateString() };
  }
}

const MenuItemView: React.FC<{ item: IMenuItem; showPrices: boolean; locale: string }> = ({ item, showPrices, locale }) => (
  <li className={styles.item}>
    <div className={styles.itemText}>
      <div className={styles.itemName}>{item.name}</div>
      {item.description && <div className={styles.itemDescription}>{item.description}</div>}
      {item.tags.length > 0 && (
        <div className={styles.tags}>
          {item.tags.map((tag) => (
            <span key={tag} className={styles.tag}>
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
    {showPrices && item.prices.length > 0 && (
      <div className={styles.prices}>
        {item.prices.map((price, index) => (
          <div key={index} className={styles.price}>
            {price.label && <span className={styles.priceLabel}>{price.label}</span>}
            <span>{formatPrice(price, locale)}</span>
          </div>
        ))}
      </div>
    )}
  </li>
);

const DayCard: React.FC<{ day: IMenuDay; showPrices: boolean; locale: string; today: Date }> = ({
  day,
  showPrices,
  locale,
  today
}) => {
  const date = parseIsoDate(day.date);
  const isToday = isSameDay(date, today);
  const label = formatDay(date, locale);
  const hasItems = day.categories.some((c) => c.items.length > 0);
  const showCategoryNames = day.categories.length > 1;

  return (
    <section className={`${styles.day} ${isToday ? styles.today : ''}`} aria-current={isToday ? 'date' : undefined}>
      <header className={styles.dayHeader}>
        <span className={styles.weekday}>{label.weekday}</span>
        <span className={styles.date}>{label.date}</span>
        {isToday && <span className={styles.todayBadge}>{strings.Today}</span>}
      </header>
      {!hasItems && <div className={styles.empty}>{strings.NoMenusForDay}</div>}
      {day.categories
        .filter((c) => c.items.length > 0)
        .map((category, index) => (
          <div key={`${category.name}-${index}`} className={styles.category}>
            {showCategoryNames && <h4 className={styles.categoryName}>{category.name}</h4>}
            <ul className={styles.items}>
              {category.items.map((item, itemIndex) => (
                <MenuItemView key={`${item.name}-${itemIndex}`} item={item} showPrices={showPrices} locale={locale} />
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
};

const WeekView: React.FC<{
  week: IMenuWeek | undefined;
  emptyText: string;
  showPrices: boolean;
  hidePastDays: boolean;
  locale: string;
  today: Date;
}> = ({ week, emptyText, showPrices, hidePastDays, locale, today }) => {
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = (week?.days || [])
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((d) => !hidePastDays || parseIsoDate(d.date) >= todayStart);

  if (days.length === 0) {
    return <MessageBar messageBarType={MessageBarType.info}>{emptyText}</MessageBar>;
  }

  return (
    <div className={styles.days}>
      {days.map((day) => (
        <DayCard key={day.date} day={day} showPrices={showPrices} locale={locale} today={today} />
      ))}
    </div>
  );
};

export default class Menuplan extends React.Component<IMenuplanProps, IState> {
  private _mounted: boolean = false;

  constructor(props: IMenuplanProps) {
    super(props);
    this.state = { loading: true };
  }

  public componentDidMount(): void {
    this._mounted = true;
    this._load(false).catch(() => undefined);
  }

  public componentDidUpdate(prevProps: IMenuplanProps): void {
    if (JSON.stringify(prevProps.query) !== JSON.stringify(this.props.query)) {
      this._load(false).catch(() => undefined);
    }
  }

  public componentWillUnmount(): void {
    this._mounted = false;
  }

  private async _load(bypassCache: boolean): Promise<void> {
    this.setState({ loading: true, error: undefined });
    try {
      const data = await this.props.service.getMenuplan(this.props.query, bypassCache);
      if (this._mounted) {
        this.setState({ loading: false, data });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (this._mounted) {
        this.setState({
          loading: false,
          data: undefined,
          error: message === 'PROXY_URL_MISSING' ? strings.ErrorProxyMissing : message
        });
      }
    }
  }

  private _websiteUrl(): string {
    const { storeName, menuName } = this.props.query;
    return `https://sv-gastronomie.ch/menu/${encodeURIComponent(storeName)}/${encodeURIComponent(menuName)}`;
  }

  public render(): React.ReactElement<IMenuplanProps> {
    const { title, showPrices, hidePastDays, locale, query } = this.props;
    const { loading, error, data } = this.state;
    const today = new Date();
    const thisMonday = startOfIsoWeek(today);
    const nextMonday = addDays(thisMonday, 7);
    const thisIso = getIsoWeek(thisMonday);
    const nextIso = getIsoWeek(nextMonday);

    const thisWeek = data ? findWeek(data.weeks, thisMonday) : undefined;
    const nextWeek = data ? findWeek(data.weeks, nextMonday) : undefined;
    const nextWeekHasDays = !!nextWeek && nextWeek.days.length > 0;

    return (
      <div className={styles.menuplan}>
        <div className={styles.titleRow}>
          <div>
            {title && <h2 className={styles.title}>{title}</h2>}
            {(data?.storeName || query.storeName) && (
              <div className={styles.subtitle}>
                <Icon iconName="EatDrink" className={styles.subtitleIcon} />
                {data?.storeName || query.storeName}
                {(data?.menuName || query.menuName) && ` · ${data?.menuName || query.menuName}`}
              </div>
            )}
          </div>
          {query.storeName && (
            <Link href={this._websiteUrl()} target="_blank" rel="noopener noreferrer" className={styles.websiteLink}>
              {strings.OpenOnWebsite}
            </Link>
          )}
        </div>

        {query.dataSource === 'demo' && (
          <MessageBar messageBarType={MessageBarType.warning} className={styles.notice}>
            {strings.DemoNotice}
          </MessageBar>
        )}

        {loading && <Spinner size={SpinnerSize.large} label={strings.Loading} className={styles.spinner} />}

        {!loading && error && (
          <MessageBar
            messageBarType={MessageBarType.error}
            isMultiline
            actions={
              <DefaultButton onClick={() => this._load(true)} text={strings.Retry} />
            }
          >
            <strong>{strings.ErrorTitle}</strong> {error}
          </MessageBar>
        )}

        {!loading && !error && data && (
          <Pivot aria-label={title || 'Menüplan'} overflowBehavior="menu">
            <PivotItem headerText={`${strings.ThisWeek} (${strings.WeekLabel} ${thisIso.week})`} itemKey="this">
              <WeekView
                week={thisWeek}
                emptyText={strings.NoMenus}
                showPrices={showPrices}
                hidePastDays={hidePastDays}
                locale={locale}
                today={today}
              />
            </PivotItem>
            {nextWeekHasDays ? (
              <PivotItem headerText={`${strings.NextWeek} (${strings.WeekLabel} ${nextIso.week})`} itemKey="next">
                <WeekView
                  week={nextWeek}
                  emptyText={strings.NextWeekNotAvailable}
                  showPrices={showPrices}
                  hidePastDays={false}
                  locale={locale}
                  today={today}
                />
              </PivotItem>
            ) : (
              <PivotItem
                headerText={`${strings.NextWeek} (${strings.WeekLabel} ${nextIso.week})`}
                itemKey="next"
                headerButtonProps={{ title: strings.NextWeekNotAvailable }}
              >
                <MessageBar messageBarType={MessageBarType.info}>{strings.NextWeekNotAvailable}</MessageBar>
              </PivotItem>
            )}
          </Pivot>
        )}
      </div>
    );
  }
}
