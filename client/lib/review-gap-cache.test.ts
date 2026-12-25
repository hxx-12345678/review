import assert from "node:assert/strict"
import test from "node:test"
import {
  REVIEW_GAP_TTL_MS,
  forgetAllGaps,
  isFreshGap,
  loadGapPayload,
  peekGap,
  rememberGap,
} from "./review-gap-cache"

test("a fresh payload is served with no request at all", async () => {
  forgetAllGaps()
  rememberGap("biz_1", { gap: "High" })
  let calls = 0
  const res = await loadGapPayload("biz_1", async () => {
    calls++
    return { gap: "Low" }
  })
  assert.equal(calls, 0, "switching tabs must not re-hit the API")
  assert.equal(res.requestMade, false)
  assert.equal(res.fromCache, true)
  assert.equal(res.data.gap, "High")
})

test("a stale payload refetches once and replaces the entry", async () => {
  forgetAllGaps()
  const old = Date.now() - REVIEW_GAP_TTL_MS - 1
  rememberGap("biz_2", { gap: "Low" }, old)
  assert.equal(isFreshGap(peekGap("biz_2")), false)
  let calls = 0
  const res = await loadGapPayload("biz_2", async () => {
    calls++
    return { gap: "High" }
  })
  assert.equal(calls, 1)
  assert.equal(res.requestMade, true)
  assert.equal(res.data.gap, "High")
  assert.equal(peekGap("biz_2")!.data.gap, "High")
})

test("concurrent mounts share one in-flight request", async () => {
  forgetAllGaps()
  let calls = 0
  let release: (v: any) => void = () => {}
  const gate = new Promise((r) => { release = r })
  const fetcher = async () => {
    calls++
    await gate
    return { gap: "Medium" }
  }

  const a = loadGapPayload("biz_3", fetcher)
  const b = loadGapPayload("biz_3", fetcher)
  release(null)
  const [ra, rb] = await Promise.all([a, b])

  assert.equal(calls, 1, "two simultaneous renders must not double the Google cost")
  assert.equal(ra.data.gap, "Medium")
  assert.equal(rb.data.gap, "Medium")
})

test("an explicit refresh always goes to the network", async () => {
  forgetAllGaps()
  rememberGap("biz_4", { gap: "Low" })
  let calls = 0
  const res = await loadGapPayload("biz_4", async () => {
    calls++
    return { gap: "High" }
  }, { force: true })
  assert.equal(calls, 1)
  assert.equal(res.data.gap, "High")
})

test("a failed refresh keeps the last good payload", async () => {
  forgetAllGaps()
  rememberGap("biz_5", { gap: "Low" })
  await assert.rejects(
    loadGapPayload("biz_5", async () => { throw new Error("quota") }, { force: true }),
    /quota/,
  )
  assert.equal(peekGap("biz_5")!.data.gap, "Low", "a quota error must not blank the card")
})

test("a failed first load caches nothing, so the next visit retries", async () => {
  forgetAllGaps()
  await assert.rejects(
    loadGapPayload("biz_6", async () => { throw new Error("quota") }),
    /quota/,
  )
  assert.equal(peekGap("biz_6"), undefined)
})

test("businesses do not share cached payloads", async () => {
  forgetAllGaps()
  rememberGap("biz_a", { gap: "Low" })
  const res = await loadGapPayload("biz_b", async () => ({ gap: "High" }))
  assert.equal(res.data.gap, "High")
  assert.equal(peekGap("biz_a")!.data.gap, "Low")
})
