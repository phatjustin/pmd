import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('manage a patient and update the summary when notes change', async ({ page, request }) => {
  const name = 'Example' + randomUUID().slice(0, 8)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Recent patients' })).toBeVisible()
  await page.getByRole('link', { name: 'Add patient' }).click()
  await page.getByLabel('First name').fill(name)
  await page.getByLabel('Last name').fill('Rivera')
  await page.getByLabel('Date of birth').fill('1985-05-07')
  await page.getByLabel('Conditions', { exact: true }).fill('Asthma')
  await page.getByRole('button', { name: 'Create patient' }).click()
  await expect(page.getByRole('heading', { name: name + ' Rivera' })).toBeVisible()
  const url = '/api' + new URL(page.url()).pathname
  let deleted = false
  try {
    await page.getByRole('link', { name: 'Edit patient' }).click()
    await page.getByLabel('Last name').fill('Taylor')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('heading', { name: name + ' Taylor' })).toBeVisible()
    await page.getByRole('button', { name: 'Summary' }).click()
    await expect(page.getByText(/No clinical notes have/)).toBeVisible()
    await page.getByRole('button', { name: 'Clinical notes' }).click()
    await page.getByLabel('New note').fill('Requested visit records.')
    await page.getByRole('button', { name: 'Add note' }).click()
    await expect(page.locator('article')).toContainText('Requested visit records.')
    await page.getByRole('button', { name: 'Summary' }).click()
    await expect(page.locator('.narrative')).toContainText('Requested visit records.')
    await page.getByRole('button', { name: 'Clinical notes' }).click()
    await page.getByRole('button', { name: 'Delete note' }).click()
    await page.getByRole('button', { name: 'Confirm deletion' }).click()
    await expect(page.getByText('No clinical notes yet.')).toBeVisible()
    await page.getByRole('button', { name: 'Summary' }).click()
    await expect(page.getByText(/No clinical notes have/)).toBeVisible()
    await page.getByRole('navigation').getByText('Patients').click()
    await page.getByRole('searchbox').fill(name)
    await expect(page.getByText('1–1 of 1 patient')).toBeVisible()
    await page.getByRole('link', { name: name + ' Taylor' }).click()
    await page.getByRole('button', { name: 'Delete patient' }).click()
    await page.getByRole('button', { name: 'Confirm deletion' }).click()
    await expect(page).toHaveURL(
      (url) => url.pathname === '/patients' && url.searchParams.get('search') === name,
    )
    await expect(page.getByRole('searchbox')).toHaveValue(name)
    await expect(page.getByText('No patients found')).toBeVisible()
    expect((await request.get(url)).status()).toBe(404)
    deleted = true
  } finally {
    if (!deleted) await request.delete(url)
  }
})
test('validation preserves form input', async ({ page }) => {
  await page.goto('/patients/new')
  await page.getByLabel('First name').fill('Test')
  await page.getByRole('button', { name: 'Create patient' }).click()
  await expect(page.getByLabel('Last name')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('First name')).toHaveValue('Test')
})
test('handle an unavailable API and retry', async ({ page }) => {
  await page.route('**/api/patients?*', (route) =>
    route.fulfill({ status: 500, json: { detail: 'Temporarily unavailable' } }),
  )
  await page.goto('/patients')
  await expect(page.getByRole('alert')).toContainText('Temporarily unavailable')
  await page.unroute('**/api/patients?*')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('tbody tr').first()).toBeVisible()
})

test('keeps unsaved values after a failed request', async ({ page }) => {
  await page.route('**/api/patients', (route) =>
    route.fulfill({ status: 500, json: { detail: 'Unable to save' } }),
  )
  await page.goto('/patients/new')
  await page.getByLabel('First name').fill('Kate')
  await page.getByLabel('Last name').fill('Santos')
  await page.getByLabel('Date of birth').fill('1994-10-12')
  await page.getByRole('button', { name: 'Create patient' }).click()
  await expect(page.getByRole('alert')).toContainText('Unable to save')
  await expect(page.getByLabel('First name')).toHaveValue('Kate')
  await expect(page.getByLabel('Last name')).toHaveValue('Santos')
})

test('keeps each medical entry intact when editing an unrelated field', async ({
  page,
  request,
}) => {
  const profile = {
    first_name: 'Pat',
    last_name: 'Example',
    date_of_birth: '1990-01-01',
    conditions: ['Migraine, unspecified'],
    allergies: ['Dust, pollen'],
  }
  const response = await request.post('/api/patients', { data: profile })
  expect(response.status()).toBe(201)
  const path = '/patients/' + (await response.json()).id
  try {
    await page.goto(path + '/edit')
    await page.getByLabel('Phone').fill('3235550142')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page).toHaveURL(path)
    expect(await (await request.get('/api' + path)).json()).toMatchObject({
      ...profile,
      phone: '3235550142',
    })

    await page.getByRole('link', { name: 'Edit patient' }).click()
    await page.getByRole('button', { name: 'Remove Dust, pollen' }).click()
    await page.locator('[name="allergies_none"]').check()
    const entry = page.getByLabel('Conditions', { exact: true })
    await entry.fill('Asthma, mild')
    await entry.press('Enter')
    await entry.fill('Eczema')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page).toHaveURL(path)
    expect(await (await request.get('/api' + path)).json()).toMatchObject({
      conditions: ['Migraine, unspecified', 'Asthma, mild', 'Eczema'],
      allergies: [],
    })
  } finally {
    await request.delete('/api' + path)
  }
})

test('keeps a note draft on the record and confirms before leaving', async ({ page }) => {
  await page.goto('/patients')
  await page.locator('tbody a').first().click()
  await page.getByRole('button', { name: 'Clinical notes' }).click()
  const note = page.getByLabel('New note')
  const time = page.getByLabel('Local date and time')
  await note.fill('Draft for this patient only')
  await time.fill('2026-01-02T10:15')
  await page.getByRole('button', { name: 'Summary' }).click()
  await page.getByRole('button', { name: 'Clinical notes' }).click()
  await expect(note).toHaveValue('Draft for this patient only')
  await expect(time).toHaveValue('2026-01-02T10:15')
  const back = page.locator('a.back')
  page.once('dialog', (dialog) => dialog.dismiss())
  await back.click()
  await expect(note).toHaveValue('Draft for this patient only')
  page.once('dialog', (dialog) => dialog.accept())
  await back.click()
  await page.locator('tbody a').nth(1).click()
  await page.getByRole('button', { name: 'Clinical notes' }).click()
  await expect(note).toHaveValue('')
})

test('restores the patient list after opening a record and reloading', async ({ page }) => {
  await page.goto('/patients')
  await page.getByRole('searchbox').fill('a')
  await expect(page).toHaveURL((url) => url.searchParams.get('search') === 'a')
  await page.getByLabel('Filter by status').selectOption('active')
  await page.getByLabel('Patients per page').selectOption('20')
  const sort = page.getByLabel('Sort patients')
  if (await sort.isVisible()) {
    await sort.selectOption('age:asc')
  } else {
    await page.getByRole('button', { name: 'Age', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.locator('footer')).toContainText('21–')
  const url = page.url()
  expect(Object.fromEntries(new URL(url).searchParams)).toMatchObject({
    search: 'a',
    status: 'active',
    page: '2',
    page_size: '20',
    sort_by: 'age',
  })
  const first = page.locator('tbody a').first()
  const record = await first.getAttribute('href')
  await first.click()
  await page.locator('a.back').click()
  await expect(page).toHaveURL(url)
  await page.reload()
  await expect(page.getByRole('searchbox')).toHaveValue('a')
  await expect(first).toHaveAttribute('href', record!)
})

test('API reference uses the same proxy for the schema and requests', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.locator('a[href="/api/docs"]')).toHaveCount(1)
  const docs = await request.get('/api/docs')
  expect(await docs.text()).toContain('/api/openapi.json')
  const schema = await (await request.get('/api/openapi.json')).json()
  expect(schema.servers[0].url).toBe('/api')
  const health = await request.get(schema.servers[0].url + '/health')
  expect(health.headers()['x-request-id']).toBeTruthy()
  expect(await health.json()).toEqual({ status: 'ok' })
})
