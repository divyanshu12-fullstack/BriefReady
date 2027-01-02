import { expect, test } from "@playwright/test";

test("the floating workspace link lands below the guide and stays out of the editor", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "BriefReady", exact: true }).locator("img")).toBeVisible();
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /\/icon\.png/);
  expect(await page.locator("main > section").last().getAttribute("id")).toBe("workspace");
  const jump = page.getByRole("link", { name: "Test it Yourself", exact: true });
  await expect(jump).toBeVisible();
  await page.getByRole("link", { name: "BriefReady", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(jump).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#workspace$/);
  await expect(page.getByRole("heading", { name: "Project workspace" })).toBeInViewport();
  await expect(jump).toBeHidden();
  await expect(page.getByLabel("Paste a client request")).toBeVisible();
  await expect(page.getByText("Rule Based Output", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review request", exact: true })).toHaveAccessibleDescription("Find details and draft questions.");
  await expect(page.getByRole("button", { name: "Review manually", exact: true })).toHaveAccessibleDescription("Choose the details yourself.");
  await page.getByRole("link", { name: "BriefReady", exact: true }).click();
  await expect(jump).toBeVisible();
});

test("review the studio example, highlight evidence, edit, and copy both outputs", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(page.getByRole("figure", { name: /What you get/ }).getByText(/studio ki simple website chahiye/)).toBeVisible();
  await page.getByRole("button", { name: "Try the studio example" }).click();
  await expect(page.getByRole("textbox", { name: "Paste a client request" })).toHaveValue(/^Bhai, studio ki simple website chahiye/);
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Original request" })).toBeVisible();
  const review = page.getByRole("region", { name: "Request review", exact: true });
  await expect(review.getByText("Local review", { exact: true })).toHaveCount(0);
  const confirmed = review.getByRole("region", { name: "Confirmed by the client" });
  const unclear = review.getByRole("region", { name: "Needs clarification" });
  const missing = review.getByRole("region", { name: "Missing from the request" });
  await expect(confirmed.getByText("Maximum budget: ₹18,000.", { exact: true })).toBeVisible();
  await expect(confirmed.getByText("Please keep it within ₹18,000.", { exact: true })).toBeVisible();
  await expect(confirmed.getByText(/online booking/i)).toHaveCount(0);
  await expect(unclear.getByText(/Online booking baad mein dekhte hain/)).toBeVisible();
  await expect(missing.getByText("Who supplies the website copy")).toBeVisible();
  const priorities = page.getByRole("complementary", { name: "Questions for the client" });
  const questions = priorities.getByRole("textbox", { name: "Questions for the client" });
  await expect(questions).toHaveValue(/WhatsApp or a form.*online booking/);
  await expect(questions).toHaveValue(/target launch date.*copy and photos/);
  await priorities.getByRole("button", { name: "Copy questions" }).click();
  await expect.poll(async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe(await questions.inputValue());
  await page.getByRole("button", { name: /Pasted request.*Location aur trial enquiry/ }).first().click();
  await expect(page.locator("mark")).toContainText("Location aur trial enquiry");
  const budget = page.getByRole("article").filter({ hasText: "Maximum budget: ₹18,000." });
  await expect(budget.locator(".finding-category")).toHaveText("Budget");
  await budget.getByRole("button", { name: /^Edit:/ }).click();
  await budget.getByLabel("Requirement or open decision").fill("Budget is capped at ₹18,000.");
  await budget.getByRole("button", { name: "Save item" }).click();
  const draftPanel = page.getByRole("region", { name: "Draft brief", exact: true });
  const preview = draftPanel.getByRole("region", { name: "Draft brief preview" });
  await expect(preview.getByRole("heading", { name: "Work to deliver" })).toBeVisible();
  await expect(preview).toContainText("Budget is capped at ₹18,000.");
  await draftPanel.getByRole("button", { name: "Copy brief", exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Budget is capped at ₹18,000.");
  await draftPanel.getByText("Edit brief text", { exact: true }).click();
  const brief = draftPanel.getByRole("textbox", { name: "Draft brief", exact: true });
  await expect(brief).toHaveValue(/Budget is capped at ₹18,000/);
  await expect(brief).toHaveValue(/What the client will provide\n- Client will send the logo/);
  await brief.fill("My edited project brief");
  await page.getByRole("button", { name: "Copy brief", exact: true }).click();
  await expect(page.getByRole("region", { name: "Draft brief", exact: true }).getByText("Copied.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("My edited project brief");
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
  await page.getByRole("button", { name: "Replace pasted text" }).click();
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await page.getByRole("button", { name: "Edit request", exact: true }).click();
  await expect(page.getByText("Reviewing the updated request replaces the current review and draft.", { exact: true })).toHaveCount(0);
  await page.getByLabel("Paste a client request").fill("Email: I need a landing page with a contact form.");
  await page.getByRole("button", { name: "Update review", exact: true }).click();
  await expect(page.getByRole("region", { name: "Draft brief preview" })).toContainText("Build the landing page.");
  await expect(page.getByRole("region", { name: "Missing from the request" }).getByText("Budget range or spending limit")).toBeVisible();
  await expect(page.getByRole("region", { name: "Original request" }).locator("pre")).not.toContainText("studio");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("manual confirmation requires an exact source excerpt", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Paste a client request").fill("Email: Please include a resources page for our tenants.");
  await page.getByRole("button", { name: "Review manually" }).click();
  await page.getByRole("button", { name: "Add a review item" }).click();
  const editor = page.locator(".item-editor");
  await expect(page.getByRole("region", { name: "Confirmed by the client" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Needs clarification" })).toHaveCount(0);
  await editor.getByLabel("Status").selectOption("confirmed");
  await editor.getByLabel("Brief section").selectOption("deliverable");
  await editor.getByLabel("Requirement or open decision").fill("Build a resources page.");
  await editor.getByLabel("Exact excerpt").fill("Include an events calendar");
  await editor.getByRole("button", { name: "Save item" }).click();
  await expect(editor.getByRole("alert")).toContainText("Paste an exact excerpt");
  await editor.getByLabel("Exact excerpt").fill("include a resources page");
  await editor.getByRole("button", { name: "Save item" }).click();
  await expect(page.getByRole("region", { name: "Draft brief preview" })).toContainText("Build a resources page.");
});

test("phone navigation filters reviews, returns from evidence, and preserves request edits", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Load example" }).click();
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  const workflow = page.getByRole("navigation", { name: "Project workflow" });
  await expect(page.getByRole("button", { name: "Show original text" })).toHaveAttribute("aria-expanded", "false");
  await workflow.getByRole("link", { name: "Drafts for questions and the brief" }).click();
  await expect(page.getByRole("heading", { name: "Questions for the client", exact: true })).toBeInViewport();
  await workflow.getByRole("link", { name: "Review", exact: true }).click();

  const unclear = page.getByRole("group", { name: "Filter review by status" }).getByRole("button", { name: /^Unclear/ });
  await unclear.click();
  await expect(unclear).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "Confirmed by the client" })).toHaveCount(0);
  const evidence = page.getByRole("button", { name: /Pasted request.*Online booking baad mein/ });
  await evidence.click();
  await expect(page.locator("mark")).toBeInViewport();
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

test("mobile menu reaches the guide and a case loads without overwriting an existing paste", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/#workspace");
  const banner = page.getByRole("banner");
  const menu = banner.getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  const navigation = banner.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "Examples", exact: true }).click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("heading", { name: "Examples you can try" })).toBeInViewport();
  const picker = page.getByRole("group", { name: "Choose an example" });
  const preview = page.getByLabel("Example request preview");
  for (const name of ["Pilates studio", "Photography gallery", "Tuition centre"]) {
    await picker.getByRole("button", { name, exact: true }).click();
    await expect(preview).not.toContainText(/\b(?:WhatsApp|Phone(?: notes)?|Email):/i);
  }
  await expect(page.getByRole("heading", { name: "An admissions page with two launch dates" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Product Brief", exact: true })).toBeVisible();
  await expect(page.getByLabel("Product Brief preview")).toContainText("Add a contact form.");
  await page.getByRole("group", { name: "Example output" }).getByRole("button", { name: "Client questions" }).click();
  await expect(page.getByLabel("Client questions preview")).toContainText("15 March or 18 March");
  await page.getByRole("button", { name: "Use this example" }).click();
  const input = page.getByLabel("Paste a client request");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(/Launch by 15 March[\s\S]+Launch by 18 March/);
  await expect(input).toHaveValue(/^Please build a landing page/);
  await page.getByRole("button", { name: "Load example", exact: true }).click();
  await page.getByRole("button", { name: "Keep my text" }).click();
  await expect(input).toHaveValue(/Launch by 15 March/);
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Request review" })).toBeInViewport();
  await expect(page.getByRole("region", { name: "Request review" }).getByText(/Check this against the other timing details/)).toHaveCount(2);
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("the review endpoint keeps working when AI is unavailable and rejects invalid input", async ({ request }) => {
  const fallback = await request.post("/api/review", {
    data: { text: "I need a website with a contact form.", useAI: true },
  });
  expect(fallback.ok()).toBeTruthy();
  await expect(fallback.json()).resolves.toMatchObject({ method: "local", notice: expect.stringContaining("AI review needs an OpenRouter API key.") });
  const invalid = await request.post("/api/review", { data: { text: " ", useAI: true } });
  expect(invalid.status()).toBe(400);
});
