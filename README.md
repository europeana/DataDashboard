# EDC Data Dashboard (Europeana Fork)

> [!NOTE]
> This is the Europeana fork of [EDC Data Dashboard](https://github.com/eclipse-edc/Connector), extending the frontend with Europeana DSP dashboard components (`@europeana/dsp-dashboard`). This repository does not contain production-grade code and is only intended for demonstration and development purposes for the [EDC Management API](https://github.com/eclipse-edc/Connector).

## Table of contents

1. [Overview](#overview)
2. [Configuration](#configuration)
3. [Run/Deploy the dashboard](#rundeploy-the-dashboard)
    - [Docker](#docker)
    - [Angular dev server](#angular-dev-server)
    - [Testing](#testing)
    - [Helm](#helm)
4. [Create a custom dashboard (How to use the library)](#create-a-custom-dashboard-how-to-use-the-library)
5. [Contributing](#contributing)

## Overview

The data dashboard is an Angular library (`dashboard-core`) extended by the Europeana library (`@europeana/dsp-dashboard`) and wrapped in an Angular application.
This application uses all available features from the library and acts as a default dashboard.

The dashboard uses [daisyUI](https://daisyui.com), based on [tailwindcss](https://tailwindcss.com), as its component framework.
For the EDC Management API, the [Think-iT-Labs/edc-connector-client](https://github.com/Think-iT-Labs/edc-connector-client) is used.

| Framework/Library    | Version                                                                    |
|----------------------|----------------------------------------------------------------------------|
| daisyUI              | v5                                                                         |
| tailwindcss          | v4                                                                         |
| edc-connector-client | v0.9.x (Management API v3, Catalog API v1-alpha, IdentityHub API v1-alpha) |

All the components and services are inside the libraries to make the creation of custom dashboards easier.
With the library approach, dependency management and extensibility for custom dashboards are improved.

The core library ([projects/dashboard-core](projects/dashboard-core)) is divided into multiple lazy-loadable chunks:

1. [dashboard-core](projects/dashboard-core/src/lib) includes:
   - Data model
   - Dashboard layout (header, sidebar) and general services (edc client, modals and alerts, state, data type registry)
   - Small reusable components
2. [dashboard-core/assets](projects/dashboard-core/assets) includes all components and services for the asset view.
3. [dashboard-core/catalog](projects/dashboard-core/catalog) includes all components and services for the catalog view.
4. [dashboard-core/contract-definitions](projects/dashboard-core/contract-definitions) includes all components and services for the contract definition view.
5. [dashboard-core/home](projects/dashboard-core/home) includes the home view component for introduction and view descriptions.
6. [dashboard-core/policies](projects/dashboard-core/policies) includes all components and services for the policy view.
7. [dashboard-core/transfer](projects/dashboard-core/transfer) includes all components and services for the contract and transfer history views.

Europeana-specific components and overrides live in [projects/europeana](projects/europeana).

The application is merely a wrapper to configure which parts of the library to use:

- [src/styles.css](src/styles.css): Setup for tailwindcss and daisyUI
- [src/app/app.component.ts](src/app/app.component.ts): Defines necessary configuration
- [src/app/app.config.ts](src/app/app.config.ts): Load base path and provide default config
- [src/app/app.component.html](src/app/app.component.html): Includes the dashboard layout component
- [src/app/app.routes.ts](src/app/app.routes.ts): Defines the menu items (views) and which views (parts of the library) to use.

The current default application setup integrates all available library parts, which can be customized by modifying the specified files.

## Configuration

> [!NOTE]
> Configuration loading is implemented in the Angular wrapper application as you pass the configuration to the [DashboardAppComponent](projects/dashboard-core/src/lib/dashboard-app/dashboard-app.component.ts). If you only use the library, config loading must be re-implemented.

### Connector configuration

For pre-configured connectors in the dashboard, create a JSON configuration at `public/config/edc-connector-config.json`.
The file must contain a JSON array of [EdcConfig](projects/dashboard-core/src/lib/models/edc-config.ts) objects.
The [edc-connector-config.json](public/config/edc-connector-config.json) file in this repo contains an example configuration.

> [!CAUTION]
> Be extra careful **NOT** to commit local connector changes, as they might leak sensitive information!

> [!WARNING]
> The connector config is cached in your browser's local storage under the key `currentConnector` — remember to clear this value when applying updates!

As extra safety, consider running:

```shell
git update-index --assume-unchanged public/config/edc-connector-config.json
```

before changing this file.

### Application configuration

Besides the connector configuration, there is some application configuration loaded from `public/config/app-config.json`.
The [app-config.json](public/config/app-config.json) file in this repository contains the default configuration.

The following application config values exist:

- `appTitle` (string): Set the name of the application in the header area.
  - **Default:** `EDC Dashboard`
- `documentTabTitle` (string): Set the browser tab / document title. Applied when the app config is loaded.
- `menuItems` ([MenuItem](projects/dashboard-core/src/lib/models/menu-item.ts) Array): Configure the menu items (views) of the dashboard. Set the icon, text, router path, and view description (for the home view) for each item.
- `healthCheckIntervalSeconds` (number): Sets the interval in seconds to check if the connection to the current connector is still established.
  - **Default:** `30`
- `initialTheme` (string): Set the initial theme (for available values, see the theme switcher in the top right).
- `enableUserConfig` (boolean): If enabled, the user has the ability to add connectors within the dashboard. This user-specific configuration is currently stored in the local storage of the browser, including auth keys.
  - **Default:** `false`

> [!WARNING]
> Be aware of the security risks posed by storing secrets in browser local storage when `enableUserConfig` is enabled.

### Base Path

The Angular application wrapper supports dynamic base path configuration at runtime to enable the use of container images in deployment scenarios where the dashboard is not running at the root level, but on a subpath.
To configure a base path, add a file to the deployment environment at `public/config/APP_BASE_HREF.txt` containing only the path, e.g.:

```text
/my/custom/sub/path
```

For more details on how this works, have a look at [app.config.ts](src/app/app.config.ts) and the Angular docs for [APP_BASE_HREF](https://angular.dev/api/common/APP_BASE_HREF).

## Run/Deploy the dashboard

### Docker

Run the prebuilt image from GitHub Container Registry:

```shell
docker run -p 8080:8080 \
  -v \$PWD/public/config/:/app/config \
  -v \$PWD/nginx.conf:/etc/nginx/conf.d/default.conf \
  ghcr.io/eclipse-edc/data-dashboard:latest
```

The dashboard will be available at `http://localhost:8080`.

### Angular dev server

To run the dashboard locally for Europeana development:

1. Install dependencies:
   ```shell
   npm install
   ```
2. Build the required libraries (required on first run or after pulling upstream changes):
   ```shell
   npm run lib-build
   ```
3. Build and watch the `@europeana/dsp-dashboard` library (Terminal 1):
   ```shell
   npm run europeana-start
   ```
4. Start the Angular dev server (Terminal 2):
   ```shell
   npm run start
   ```

> [!NOTE]
> `@eclipse-edc/dashboard-core` must be built at least once via `npm run lib-build` before serving. During active Europeana development, run steps 3 and 4 concurrently in separate terminals.

The dashboard will be available at `http://localhost:4200`.

### Testing

Run unit tests for `@europeana/dsp-dashboard` (powered by Vitest):

```shell
# Single run
npm run europeana-test

# Watch mode
npm run europeana-test:watch
```

### Helm

For deployments in kubernetes clusters use the Helm chart from the OCI registry.

```shell
helm install data-dashboard oci://ghcr.io/eclipse-edc/charts/data-dashboard
```

The dashboard will be available depending on your ingress/service configuration.

To apply a connector configuration, create a ConfigMap (following the [connector configuration](#connector-configuration) section)
and set this in the `volumes` and `volumeMounts` values, e.g.:
- ConfigMap
  ```yaml
  apiVersion: v1
  kind: ConfigMap
  metadata:
    name: example-config
  data:
    edc-connector-config.json: |-
      [
        {
          "connectorName": "Consumer",
          "managementUrl": "http://cp-consumer.dataspace/management",
          "defaultUrl": "http://cp-consumer.dataspace/api",
          "protocolUrl": "http://cp-consumer.dataspace/protocol",
          "federatedCatalogEnabled": true,
          "federatedCatalogUrl": "http://fc-consumer.dataspace/catalog",
          "did": "did:web:ih-consumer.dataspace"
        },
        ...
      ]
  ```
- Helm values
  ```yaml
    volumes:
      - name: config
        configMap:
          name: example-config
    volumeMounts:
      - name: config
        mountPath: /app/config/edc-connector-config.json
        subPath: edc-connector-config.json
        readOnly: true
  ```

For all available configuration options, see the [Helm chart documentation](helm/README.md).

## Create a custom dashboard (How to use the library)

Add the library and all necessary dependencies to the angular project you want to use the library in:
- Add daisyUI to your angular project (https://daisyui.com/docs/install/angular/).
- Add material-symbols to your project (https://www.npmjs.com/package/material-symbols):
    ```shell
    npm i material-symbols
    ```
- Add ngx-float-ui to your project (https://github.com/tonysamperi/ngx-float-ui):
    ```shell
    npm i ngx-float-ui
    ```
- Add edc-connector-client to your project (https://github.com/Think-iT-Labs/edc-connector-client):
    ```shell
    npm i @think-it-labs/edc-connector-client
    ```
- Add the library to your project:
    ```shell
    echo @eclipse-edc:registry=https://npm.pkg.github.com >> .npmrc
    npm i @eclipse-edc/dashboard-core
    ```
- Add the library and material-symbols to the `styles.css` to ensure that all utility classes used in the library are added to the generated css, e.g.:
    ```css
    @import 'tailwindcss';
    @import 'material-symbols/rounded.css';
    @plugin 'daisyui';
    @source '../node_modules/@eclipse-edc/dashboard-core/';
    ```
- The wrapper application in this repository can guide you how to use the library.


## Custom data types
If you have data planes with different data types than `HttpData`, you should implement a custom form like [HttpDataType](projects/dashboard-core/src/lib/common/data-address/http-data-type/http-data-type.component.ts)
and register it to the [DataTypeRegistryService](projects/dashboard-core/src/lib/services/data-type-registry.service.ts) so that this is used for the creation of data addresses for the custom type.
Otherwise, a fallback is used, where the user needs to know the properties for the data types data address.

## Custom themes
DaisyUI provides a [theme generator](https://daisyui.com/theme-generator/) that allows you to easily create a theme for your custom dashboard.



## Contributing

See [how to contribute](https://github.com/eclipse-edc/docs/blob/main/CONTRIBUTING.md) for details.
