declare interface IMenuplanWebPartStrings {
  PropertyPaneDescription: string;
  DisplayGroupName: string;
  DataGroupName: string;
  TitleFieldLabel: string;
  DataSourceFieldLabel: string;
  DataSourceDemo: string;
  DataSourceProxy: string;
  ProxyUrlFieldLabel: string;
  ProxyUrlFieldDescription: string;
  AppIdUriFieldLabel: string;
  AppIdUriFieldDescription: string;
  StoreNameFieldLabel: string;
  StoreNameFieldDescription: string;
  MenuNameFieldLabel: string;
  LanguageFieldLabel: string;
  ShowPricesFieldLabel: string;
  HidePastDaysFieldLabel: string;
  Loading: string;
  ThisWeek: string;
  NextWeek: string;
  WeekLabel: string;
  Today: string;
  NoMenus: string;
  NoMenusForDay: string;
  NextWeekNotAvailable: string;
  ErrorTitle: string;
  ErrorProxyMissing: string;
  Retry: string;
  DemoNotice: string;
  OpenOnWebsite: string;
}

declare module 'MenuplanWebPartStrings' {
  const strings: IMenuplanWebPartStrings;
  export = strings;
}
