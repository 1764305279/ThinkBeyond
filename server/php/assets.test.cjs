'use strict'
const {test} = require('node:test')
const {lab} = require('./lab.cjs')
const {exerciseAssets} = require('../tests/asset-cases.cjs')

test('PHP admin asset manifests and UI bundles match the Node service', async t=>{
  const {php,serve} = await lab(t)
  const demo = {TB_DEMO:'1',TB_DB_NAME:'tb_demo_test'}
  php(['server/php/install.php'],demo)
  const {api} = await serve(demo)
  await exerciseAssets(api)
})
