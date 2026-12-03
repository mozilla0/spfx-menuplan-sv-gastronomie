import { IReadonlyTheme } from '@microsoft/sp-component-base';
import { IMenuplanQuery, MenuplanService } from '../services/MenuplanService';

export interface IMenuplanProps {
  title: string;
  query: IMenuplanQuery;
  showPrices: boolean;
  hidePastDays: boolean;
  service: MenuplanService;
  theme: IReadonlyTheme | undefined;
  locale: string;
}
