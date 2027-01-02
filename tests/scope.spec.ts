import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("review the request and reply, approve, reopen the download, compare twice, and save a revision", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Load example" }).click();
  await page.getByRole("button", { name: "Review request", exact: true }).click();
  await page.getByRole("button", { name: "Copy questions" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Before I put together a quote");

  await page.getByRole("navigation", { name: "Project workflow" }).getByRole("link", { name: "Reply & scope" }).click();
  const reply = page.getByRole("region", { name: "Review a client reply" });
  await reply.getByRole("button", { name: "Review reply" }).click();
  await expect(reply.getByRole("alert")).toContainText("Paste the client’s reply");
  await reply.getByRole("button", { name: "Load studio reply" }).click();
  await reply.getByRole("button", { name: "Review reply" }).click();
  await expect(page.getByRole("region", { name: "Original request" }).locator("pre")).toContainText("Client reply:");
  await page.getByRole("region", { name: "Draft brief", exact: true }).getByText("Edit brief text", { exact: true }).click();
  const brief = page.getByRole("textbox", { name: "Draft brief", exact: true });
  await expect(brief).toHaveValue(/\[ \] Build the studio website\./);
  await expect(brief).not.toHaveValue(/\[ \] Build the one-page website\./);

  const website = reply.getByRole("article").filter({ hasText: "Build the one-page website." });
  await website.getByLabel("Apply to").selectOption({ label: "Build the studio website." });
  await website.getByRole("button", { name: "Replace item" }).click();
  const exclusion = reply.getByRole("article").filter({ hasText: "No online booking for launch." });
  await expect(exclusion.getByText("Explicit exclusion", { exact: true })).toBeVisible();
  await exclusion.getByLabel("Apply to").selectOption({ label: "Online booking needs confirmation." });
  await exclusion.getByRole("button", { name: "Replace item" }).click();
  await reply.getByRole("article").filter({ hasText: "WhatsApp enquiry link" }).getByRole("button", { name: "Add to review" }).click();
  const launch = reply.getByRole("article").filter({ hasText: "Launch by 20 February." });
  await launch.getByLabel("Apply to").selectOption({ label: "Launch or delivery date needs confirmation." });
  await launch.getByRole("button", { name: "Replace item" }).click();
  await expect(brief).toHaveValue(/\[ \] Build the one-page website\./);
  await expect(brief).toHaveValue(/Work left out\n- Online booking/);
  await expect(brief).not.toHaveValue(/\[ \] Online booking/);

  const approval = page.getByRole("region", { name: "Record client approval" });
  await approval.getByLabel("Project name").fill("Pune Pilates studio");
  await approval.getByLabel("Approved by").fill("Studio owner");
  await approval.getByLabel("Client’s written approval").fill("I approve the one-page scope and the WhatsApp trial enquiry button.");
  await approval.getByRole("button", { name: "Save approved scope" }).click();
  await expect(approval.getByRole("alert")).toContainText("Confirm that the client approved");
  const confirmation = approval.getByLabel("The client approved the scope shown above.");
  await confirmation.check();
  const launchItem = page.getByRole("region", { name: "Request review" }).getByRole("article").filter({ hasText: "Launch by 20 February." });
  await launchItem.getByRole("button", { name: /^Edit:/ }).click();
  await launchItem.getByLabel("Requirement or open decision").fill("Target launch date: 20 February.");
  await launchItem.getByRole("button", { name: "Save item" }).click();
  await expect(confirmation).not.toBeChecked();
  await expect(approval.getByText("The confirmed scope changed. Review it before confirming approval again.")).toBeVisible();
  await confirmation.check();
  await approval.getByRole("button", { name: "Save approved scope" }).click();
  const saved = page.getByRole("region", { name: "Approved scope" });
  await expect(saved.getByText("Version 1", { exact: true })).toBeVisible();
  await expect(saved.getByText("Explicit exclusions", { exact: true })).toBeVisible();
  const downloadEvent = page.waitForEvent("download");
  await saved.getByRole("button", { name: "Download scope file" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("pune-pilates-studio-v1.json");
  const path = await download.path();
  expect(path).toBeTruthy();
  const versionOneFile = JSON.parse(await readFile(path!, "utf8"));
  expect(JSON.stringify(versionOneFile)).not.toContain("We’d like to launch before the opening.");
  expect(JSON.stringify(versionOneFile)).toContain("Launch by 20 February.");

  const freshContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const fresh = await freshContext.newPage();
    await fresh.goto("/#workspace");
    const workspace = fresh.getByRole("region", { name: "Project workspace" });
    const scopeSection = workspace.getByRole("region", { name: "Client follow-up and scope" });
    const openFile = workspace.getByRole("button", { name: "Open scope file" });
    await expect(scopeSection).toBeHidden();
    await expect(openFile).toBeInViewport();
    const badFile = { name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{ broken") };
    const invalidFirstChooser = fresh.waitForEvent("filechooser");
    await openFile.click();
    await (await invalidFirstChooser).setFiles(badFile);
    const importAlert = workspace.getByRole("alert");
    await expect(importAlert).toContainText("not readable JSON");
    await expect(importAlert).toBeFocused();
    await expect(scopeSection).toBeHidden();
    const chooserEvent = fresh.waitForEvent("filechooser");
    await openFile.click();
    await (await chooserEvent).setFiles(path!);
    await expect(importAlert).toHaveCount(0);
    await expect(scopeSection).toBeVisible();
    const reopened = fresh.getByRole("region", { name: "Approved scope" });
    await expect(reopened.getByRole("heading", { name: "Pune Pilates studio" })).toBeVisible();
    await expect(reopened.getByText("Version 1", { exact: true })).toBeVisible();
    const comparison = fresh.getByRole("region", { name: "Check a later request" });
    await comparison.getByRole("button", { name: "Compare with approved scope" }).click();
    await expect(comparison.getByRole("alert")).toContainText("Paste a later client request");
    await comparison.getByRole("button", { name: "Load sample follow-up" }).click();
    for (let attempt = 0; attempt < 2; attempt++) {
      await comparison.getByRole("button", { name: "Compare with approved scope" }).click();
      await expect(comparison.getByRole("article")).toHaveCount(2);
      await expect(comparison.getByRole("article").filter({ hasText: "Online booking" })).toContainText("Changes agreed scope");
      await expect(comparison.getByRole("article").filter({ hasText: "Deposit payments" })).toContainText("New request");
    }
    const invalidChooser = fresh.waitForEvent("filechooser");
    await openFile.click();
    await (await invalidChooser).setFiles(badFile);
    await expect(importAlert).toContainText("not readable JSON");
    await expect(reopened.getByText("Version 1", { exact: true })).toBeVisible();
    expect(await fresh.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  } finally {
    await freshContext.close();
  }

  await reply.getByLabel("Paste the client’s reply").fill("Please include online booking for launch.");
  await reply.getByRole("button", { name: "Review reply" }).click();
  const bookingUpdate = reply.getByRole("article").filter({ hasText: "Please include online booking for launch." });
  await bookingUpdate.getByLabel("Apply to").selectOption({ label: "Online booking" });
  await bookingUpdate.getByRole("button", { name: "Replace item" }).click();
  await approval.getByLabel("Save the current review as version 2 of Pune Pilates studio").check();
  await approval.getByLabel("Approved by").fill("Studio owner");
  await approval.getByLabel("Client’s written approval").fill("I approve adding online booking to the launch scope.");
  await approval.getByLabel("The client approved the scope shown above.").check();
  await approval.getByRole("button", { name: "Save approved scope" }).click();
  await expect(saved.getByText("Version 2", { exact: true })).toBeVisible();
  await expect(saved.getByText("Explicit exclusions", { exact: true })).toHaveCount(0);
  expect(JSON.parse(await readFile(path!, "utf8"))).toEqual(versionOneFile);
});
