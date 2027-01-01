import { expect, test } from "@playwright/test";

test("review the studio example, highlight evidence, edit, and copy both outputs", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Load example" }).click();
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Original request" })).toBeVisible();
  await page.getByRole("button", { name: /WhatsApp.*Location aur trial enquiry/ }).first().click();
  await expect(page.locator("mark")).toContainText("Location aur trial enquiry");
  const budget = page.getByRole("article").filter({ hasText: "Client budget ceiling: ₹18,000." });
  await budget.getByRole("button", { name: /^Edit:/ }).click();
  await budget.getByLabel("Requirement or open decision").fill("Budget is capped at ₹18,000.");
  await budget.getByRole("button", { name: "Save item" }).click();
  const brief = page.getByRole("textbox", { name: "Draft brief", exact: true });
  await expect(brief).toHaveValue(/Budget is capped at ₹18,000/);
  await brief.fill("My edited project brief");
  await page.getByRole("button", { name: "Copy brief", exact: true }).click();
  await expect(page.getByText("Copied.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("My edited project brief");
  const questions = page.getByRole("textbox", { name: "Questions for the client" });
  await expect(questions).toHaveValue(/1\. /);
  await questions.fill("Which pages should go live first?");
  await page.getByRole("button", { name: "Copy questions", exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("Which pages should go live first?");
});

test("validate a bad paste and run a second review in the same session at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const requestAlert = page.getByRole("region", { name: "Project request" }).getByRole("alert");
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await expect(requestAlert).toHaveText("Paste some project details before starting a review.");
  await page.getByLabel("Paste a client request").fill("x".repeat(8001));
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await expect(requestAlert).toHaveText("Keep the request to 8,000 characters or fewer.");
  await page.getByRole("button", { name: "Load example" }).click();
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await page.getByRole("button", { name: "Edit request", exact: true }).click();
  await page.getByLabel("Paste a client request").fill("Email: I need a landing page with a contact form.");
  await page.getByRole("button", { name: "Review updated request" }).click();
  await expect(page.getByRole("textbox", { name: "Draft brief", exact: true })).toHaveValue(/\[ \] Build the landing page/);
  await expect(page.locator(".original")).not.toContainText("studio");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("manual confirmation requires an exact source excerpt", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Paste a client request").fill("Email: Please include a resources page for our tenants.");
  await page.getByRole("button", { name: "Review manually" }).click();
  await page.getByRole("button", { name: "Add a review item" }).click();
  const editor = page.locator(".item-editor");
  await editor.getByLabel("Status").selectOption("confirmed");
  await editor.getByLabel("Brief section").selectOption("deliverable");
  await editor.getByLabel("Requirement or open decision").fill("Build a resources page.");
  await editor.getByLabel("Exact excerpt").fill("Include an events calendar");
  await editor.getByRole("button", { name: "Save item" }).click();
  await expect(editor.getByRole("alert")).toContainText("Paste an exact excerpt");
  await editor.getByLabel("Exact excerpt").fill("include a resources page");
  await editor.getByRole("button", { name: "Save item" }).click();
  await expect(page.getByRole("textbox", { name: "Draft brief", exact: true })).toHaveValue(/\[ \] Build a resources page/);
});

test("phone navigation filters reviews, returns from evidence, and preserves request edits", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Load example" }).click();
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  const workflow = page.getByRole("navigation", { name: "Project workflow" });
  await expect(page.getByRole("button", { name: "Show original text" })).toHaveAttribute("aria-expanded", "false");
  await workflow.getByRole("link", { name: "Brief & questions" }).click();
  await expect(page.getByRole("heading", { name: "Draft brief", exact: true })).toBeInViewport();
  await workflow.getByRole("link", { name: "Review", exact: true }).click();

  const unclear = page.getByRole("group", { name: "Filter review by status" }).getByRole("button", { name: /^Unclear/ });
  await unclear.click();
  await expect(unclear).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".item .status.confirmed")).toHaveCount(0);
  const evidence = page.getByRole("button", { name: /WhatsApp.*Online booking baad mein/ });
  await evidence.click();
  await expect(page.locator("mark")).toBeVisible();
  await page.getByRole("button", { name: "Back to review item" }).click();
  await expect(evidence).toBeFocused();
  await expect(page.getByRole("button", { name: "Show original text" })).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: "Edit request", exact: true }).click();
  await page.getByLabel("Paste a client request").fill("Working edit with an updated project description.");
  await evidence.click();
  await page.getByRole("button", { name: "Continue editing request" }).click();
  await expect(page.getByLabel("Paste a client request")).toHaveValue("Working edit with an updated project description.");
  await page.getByRole("button", { name: "Cancel edit" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("the review endpoint keeps working when AI is unavailable and rejects invalid input", async ({ request }) => {
  const fallback = await request.post("/api/review", {
    data: { text: "I need a website with a contact form.", useAI: true },
  });
  expect(fallback.ok()).toBeTruthy();
  await expect(fallback.json()).resolves.toMatchObject({ method: "local", notice: "AI review is unavailable. Continue with the local review." });
  const invalid = await request.post("/api/review", { data: { text: " ", useAI: true } });
  expect(invalid.status()).toBe(400);
});
