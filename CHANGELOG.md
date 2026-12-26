# Changelog

## [2.16.1](https://github.com/compliance-framework/ui/compare/v2.16.0...v2.16.1) (2026-12-26)


### Bug Fixes

* **deps:** patch OS packages in nginx:stable-alpine (ALPINE-CVE-2026-140044, ALPINE-CVE-2026-4738) ([#459](https://github.com/compliance-framework/ui/issues/459)) ([a3b6ba3](https://github.com/compliance-framework/ui/commit/a3b6ba3a0382148a1104ec27404e125981cc3194))
* **profiles:** handle imports whose control lists the API leaves out ([#467](https://github.com/compliance-framework/ui/issues/467)) ([72d4ab3](https://github.com/compliance-framework/ui/commit/72d4ab35afb2065cf84a6de771e2e0a3fed56f1f))
* **profiles:** resolve the imported catalog when back-matter loads after imports ([#458](https://github.com/compliance-framework/ui/issues/458)) ([f927ca3](https://github.com/compliance-framework/ui/commit/f927ca32eb81ddb1285ab8d897ccf9f42aee9180))

## [2.16.0](https://github.com/compliance-framework/ui/compare/v2.15.3...v2.16.0) (2026-12-15)


### Features

* **agent-config:** show effector actions on Effective summary with overlay-safe edits ([#456](https://github.com/compliance-framework/ui/issues/456)) ([f570074](https://github.com/compliance-framework/ui/commit/f570074cfb0e2daca40d235eb75ac051e532aaa6))
* effectors ([#448](https://github.com/compliance-framework/ui/issues/448)) ([ae29b44](https://github.com/compliance-framework/ui/commit/ae29b44bbfbcf1b4ec67e26f719caeb1dd8b80d9))
* **filters:** publish compliance badges for saved filters ([#440](https://github.com/compliance-framework/ui/issues/440)) ([b072457](https://github.com/compliance-framework/ui/commit/b0724578a40c1dfe1b9651d58b3ddeb01a7f59b6))
* replace the default Vue favicon with the CCF logo ([#450](https://github.com/compliance-framework/ui/issues/450)) ([6aa5f3c](https://github.com/compliance-framework/ui/commit/6aa5f3c59462ca63d2fb9b14300928513086d333))


### Bug Fixes

* **components:** keep a filter's SSP binding when linking it to a component ([#441](https://github.com/compliance-framework/ui/issues/441)) ([63cf87a](https://github.com/compliance-framework/ui/commit/63cf87ac06f5a18e0ac13f5ba753a16653af2851))
* **deps:** patch OS packages in nginx:stable-alpine (ALPINE-CVE-2026-107493, ALPINE-CVE-2026-107494, ALPINE-CVE-2026-11979, ALPINE-CVE-2026-121482, and 9 more) ([#443](https://github.com/compliance-framework/ui/issues/443)) ([7d91f84](https://github.com/compliance-framework/ui/commit/7d91f84e3581229749934de75fa76a9c0b184f94))
* edge case fixes for empty states, sidebar highlight and preferences saves ([#453](https://github.com/compliance-framework/ui/issues/453)) ([068ad08](https://github.com/compliance-framework/ui/commit/068ad08dff37cbf23c74a673123da4a4d0ef7e87))
* **effectors:** form validation, naming and CEL editor usability ([#451](https://github.com/compliance-framework/ui/issues/451)) ([4c93d0a](https://github.com/compliance-framework/ui/commit/4c93d0adc6ecc2bfe62aa71050c5a1391e207b89))
* make sidebar folder headers behave like the links ([#452](https://github.com/compliance-framework/ui/issues/452)) ([68f32a9](https://github.com/compliance-framework/ui/commit/68f32a9d725731994ea125160d82a23b6f4a35e3))

## [2.15.3](https://github.com/compliance-framework/ui/compare/v2.15.2...v2.15.3) (2026-12-02)


### Bug Fixes

* **deps:** patch OS packages in nginx:stable-alpine (ALPINE-CVE-2026-107493, ALPINE-CVE-2026-11979, ALPINE-CVE-2026-124709, ALPINE-CVE-2026-4738, and 5 more) ([#418](https://github.com/compliance-framework/ui/issues/418)) ([35c7ef5](https://github.com/compliance-framework/ui/commit/35c7ef568c66d3e6ff6c7001fa00934f70d7de97))
* **deps:** patch OS packages in nginx:stable-alpine (ALPINE-CVE-2026-107496, ALPINE-CVE-2026-113425, ALPINE-CVE-2026-118899, ALPINE-CVE-2026-121810, and 11 more) ([#407](https://github.com/compliance-framework/ui/issues/407)) ([492bb08](https://github.com/compliance-framework/ui/commit/492bb08a9acac316af88d4580aebe2c80b5e6a3d))
* **deps:** patch OS packages in nginx:stable-alpine (ALPINE-CVE-2026-107496, ALPINE-CVE-2026-4738, ALPINE-CVE-2026-86144, ALPINE-CVE-2026-88823, and 2 more) ([#410](https://github.com/compliance-framework/ui/issues/410)) ([0d98636](https://github.com/compliance-framework/ui/commit/0d98636f52c60e2b78438e613c6fe85810016d70))
* **deps:** patch OS packages in nginx:stable-alpine (ALPINE-CVE-2026-11979, ALPINE-CVE-2026-4738, ALPINE-CVE-2026-86138, ALPINE-CVE-2026-86139, and 3 more) ([#414](https://github.com/compliance-framework/ui/issues/414)) ([e606c90](https://github.com/compliance-framework/ui/commit/e606c90ef758fb1a00e5d7f738ad260e89cdc797))
* **deps:** patch OS packages in nginx:stable-alpine (ALPINE-CVE-2026-4738, ALPINE-CVE-2026-87636, ALPINE-CVE-2026-9947) ([#396](https://github.com/compliance-framework/ui/issues/396)) ([772409d](https://github.com/compliance-framework/ui/commit/772409da7d997eb34c7a75999e7fd6162bd69e5c))
* **docker:** re-run apk upgrade when Alpine publishes fixes (OpenSSL CVE-2026-107494 and 3 more) ([#439](https://github.com/compliance-framework/ui/issues/439)) ([439361f](https://github.com/compliance-framework/ui/commit/439361fb1cdd2e57aa51885ca3424bfee4915a4c))

## [2.15.2](https://github.com/compliance-framework/ui/compare/v2.15.1...v2.15.2) (2026-11-07)


### Bug Fixes

* **deps:** patch OS packages in nginx:stable-alpine (CVE-2026-4738) ([#393](https://github.com/compliance-framework/ui/issues/393)) ([ee6d1ae](https://github.com/compliance-framework/ui/commit/ee6d1aead58f1866cc0ba575d1be9a6a3d800432))
* keep the demo feedback dialog narrower than the screen ([#387](https://github.com/compliance-framework/ui/issues/387)) ([5e406cc](https://github.com/compliance-framework/ui/commit/5e406ccdd3b664b2fd4d2ec8e932ff27acf03c98))

## [2.15.1](https://github.com/compliance-framework/ui/compare/v2.15.0...v2.15.1) (2026-11-06)


### Bug Fixes

* **assessment-results:** read import-ap under its camelCased key ([#353](https://github.com/compliance-framework/ui/issues/353)) ([17b9436](https://github.com/compliance-framework/ui/commit/17b94363dfcc935899ce4c6c9fb1d1cfcce62593))
* **evidence:** render control evidence whose labels are null ([#352](https://github.com/compliance-framework/ui/issues/352)) ([a6f3d0a](https://github.com/compliance-framework/ui/commit/a6f3d0a55e925e98b51a8922cda1fae8c3652a8e))
* **ssp:** stop the characteristics editor wiping information types ([#351](https://github.com/compliance-framework/ui/issues/351)) ([1209d33](https://github.com/compliance-framework/ui/commit/1209d338c8f3c37d9e935650d87657e71926f6a5))

## [2.15.0](https://github.com/compliance-framework/ui/compare/v2.14.0...v2.15.0) (2026-11-06)


### Features

* add reusable error handling utilities and integrate into user management components ([#141](https://github.com/compliance-framework/ui/issues/141)) ([2badd16](https://github.com/compliance-framework/ui/commit/2badd1607c631d7a1a5d0aa3ffb7a187440864a6))


### Bug Fixes

* **deps:** patch OS packages in nginx:stable-alpine (CVE-2026-107928, CVE-2026-107929, CVE-2026-111497, CVE-2026-113351, and 23 more) ([#388](https://github.com/compliance-framework/ui/issues/388)) ([d3e315e](https://github.com/compliance-framework/ui/commit/d3e315e3fb1998ead10234e29348e5dacbecba4c))

## [2.14.0](https://github.com/compliance-framework/ui/compare/v2.13.0...v2.14.0) (2026-11-02)


### Features

* feedback button for the public demo ([#386](https://github.com/compliance-framework/ui/issues/386)) ([eca859f](https://github.com/compliance-framework/ui/commit/eca859f45518c6ef8a4c8dc7ab31948a40a105ba))


### Bug Fixes

* **deps:** patch OS packages in nginx:stable-alpine (CVE-2026-111497, CVE-2026-92392) ([#383](https://github.com/compliance-framework/ui/issues/383)) ([2ed9808](https://github.com/compliance-framework/ui/commit/2ed9808e6593664f2f030773c6ef8c1a5fbe4bcf))

## [2.13.0](https://github.com/compliance-framework/ui/compare/v2.12.1...v2.13.0) (2026-10-28)


### Features

* **evidence:** split Evidence into This System and Global pages ([#362](https://github.com/compliance-framework/ui/issues/362)) ([e81b86d](https://github.com/compliance-framework/ui/commit/e81b86d66f10a2fb32f9ec7ffe39fe8af325b1d4))
* **filters:** build filters from in-scope evidence inside a scoped SSP ([#363](https://github.com/compliance-framework/ui/issues/363)) ([d62daf4](https://github.com/compliance-framework/ui/commit/d62daf4148480a0e2419f2412b1eb4024730bdc8))
* **filters:** let filters follow their SSP's scope ([#364](https://github.com/compliance-framework/ui/issues/364)) ([0af3bdf](https://github.com/compliance-framework/ui/commit/0af3bdf67c566601223acc1b6a8337278ce4330c))
* **nav:** reorganise navigation into This System and Global (POC) ([#357](https://github.com/compliance-framework/ui/issues/357)) ([a1f47cb](https://github.com/compliance-framework/ui/commit/a1f47cb982c2f6f6782fe453cb495ab3743bfe58))
* **ssp-templates:** admin list, routes, nav and types for SSP templates ([#366](https://github.com/compliance-framework/ui/issues/366)) ([f7e0cfc](https://github.com/compliance-framework/ui/commit/f7e0cfc3e31d9471e551ae0562993d0c5f7445a5))
* **ssp-templates:** create and edit SSP templates in a dialog form ([#367](https://github.com/compliance-framework/ui/issues/367)) ([3a8623f](https://github.com/compliance-framework/ui/commit/3a8623fdaae172e36aad54aa0f4ed6fc05bba097))
* **ssp-templates:** preview, run and created SSPs on the template page ([#368](https://github.com/compliance-framework/ui/issues/368)) ([7240bf6](https://github.com/compliance-framework/ui/commit/7240bf626b0bf86c65fa1f59a63e3aa3307ec94d))
* **ssp:** add a Scope tab to edit an SSP's evidence scope ([#361](https://github.com/compliance-framework/ui/issues/361)) ([20aa42e](https://github.com/compliance-framework/ui/commit/20aa42e60cf4e269287c503dc6f797268c81c014))


### Bug Fixes

* **deps:** update dependency vite to v6.4.4 [security] ([#369](https://github.com/compliance-framework/ui/issues/369)) ([705799e](https://github.com/compliance-framework/ui/commit/705799e09ff2a6182a4948bd6f64903ab5ce2b3f))
* do not turn on `exactOptionalPropertyTypes` for now ([92d37bc](https://github.com/compliance-framework/ui/commit/92d37bc346bea3d491e3382c5e59c77cd95e7e05))
* **docker:** patch Brotli CVE-2026-111497 in the ui image ([#373](https://github.com/compliance-framework/ui/issues/373)) ([1eca528](https://github.com/compliance-framework/ui/commit/1eca52835e3a3e2539ac59440f5e944bb08cf934))
