import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Version } from '@microsoft/sp-core-library';
import {
  type IPropertyPaneConfiguration,
  PropertyPaneChoiceGroup,
  PropertyPaneTextField,
  PropertyPaneToggle
} from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import { IReadonlyTheme } from '@microsoft/sp-component-base';

import * as strings from 'MenuplanWebPartStrings';
import Menuplan from './components/Menuplan';
import { IMenuplanProps } from './components/IMenuplanProps';
import { DataSource, MenuplanService } from './services/MenuplanService';

export interface IMenuplanWebPartProps {
  title: string;
  dataSource: DataSource;
  proxyUrl: string;
  appIdUri: string;
  storeName: string;
  menuName: string;
  language: string;
  showPrices: boolean;
  hidePastDays: boolean;
}

export default class MenuplanWebPart extends BaseClientSideWebPart<IMenuplanWebPartProps> {
  private _root: Root | undefined;
  private _service: MenuplanService | undefined;
  private _theme: IReadonlyTheme | undefined;

  protected onInit(): Promise<void> {
    this._service = new MenuplanService(this.context);
    return super.onInit();
  }

  public render(): void {
    const element: React.ReactElement<IMenuplanProps> = React.createElement(Menuplan, {
      title: this.properties.title,
      query: {
        dataSource: this.properties.dataSource || 'demo',
        proxyUrl: this.properties.proxyUrl || '',
        appIdUri: this.properties.appIdUri || '',
        storeName: this.properties.storeName || '',
        menuName: this.properties.menuName || '',
        language: this.properties.language || 'de-CH'
      },
      showPrices: this.properties.showPrices !== false,
      hidePastDays: !!this.properties.hidePastDays,
      service: this._service as MenuplanService,
      theme: this._theme,
      locale: this.context.pageContext.cultureInfo.currentUICultureName || 'de-CH'
    });

    if (!this._root) {
      this._root = createRoot(this.domElement);
    }
    this._root.render(element);
  }

  protected onThemeChanged(currentTheme: IReadonlyTheme | undefined): void {
    this._theme = currentTheme;
    if (!currentTheme) {
      return;
    }
    const { semanticColors, palette } = currentTheme;
    const style = this.domElement.style;
    if (semanticColors) {
      style.setProperty('--mp-bodyText', semanticColors.bodyText || null);
      style.setProperty('--mp-bodySubtext', semanticColors.bodySubtext || null);
      style.setProperty('--mp-cardBackground', semanticColors.bodyBackground || null);
      style.setProperty('--mp-border', semanticColors.bodyDivider || null);
      style.setProperty('--mp-link', semanticColors.link || null);
    }
    if (palette) {
      style.setProperty('--mp-accent', palette.themePrimary || null);
      style.setProperty('--mp-accentLight', palette.themeLighterAlt || null);
    }
  }

  protected onDispose(): void {
    this._root?.unmount();
    this._root = undefined;
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected get disableReactivePropertyChanges(): boolean {
    // Textfelder erst beim Schliessen des Bereichs übernehmen – verhindert Requests pro Tastendruck
    return true;
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    const isProxy = this.properties.dataSource === 'proxy';
    return {
      pages: [
        {
          header: { description: strings.PropertyPaneDescription },
          groups: [
            {
              groupName: strings.DisplayGroupName,
              groupFields: [
                PropertyPaneTextField('title', { label: strings.TitleFieldLabel }),
                PropertyPaneToggle('showPrices', { label: strings.ShowPricesFieldLabel }),
                PropertyPaneToggle('hidePastDays', { label: strings.HidePastDaysFieldLabel })
              ]
            },
            {
              groupName: strings.DataGroupName,
              groupFields: [
                PropertyPaneChoiceGroup('dataSource', {
                  label: strings.DataSourceFieldLabel,
                  options: [
                    { key: 'demo', text: strings.DataSourceDemo },
                    { key: 'proxy', text: strings.DataSourceProxy }
                  ]
                }),
                PropertyPaneTextField('storeName', {
                  label: strings.StoreNameFieldLabel,
                  description: strings.StoreNameFieldDescription
                }),
                PropertyPaneTextField('menuName', { label: strings.MenuNameFieldLabel }),
                PropertyPaneTextField('language', { label: strings.LanguageFieldLabel }),
                PropertyPaneTextField('proxyUrl', {
                  label: strings.ProxyUrlFieldLabel,
                  description: strings.ProxyUrlFieldDescription,
                  disabled: !isProxy
                }),
                PropertyPaneTextField('appIdUri', {
                  label: strings.AppIdUriFieldLabel,
                  description: strings.AppIdUriFieldDescription,
                  disabled: !isProxy
                })
              ]
            }
          ]
        }
      ]
    };
  }
}
