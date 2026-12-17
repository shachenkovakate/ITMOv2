window.DIFF_EXAMPLES = {
  risks: `diff --git a/review.py b/review.py
--- a/review.py
+++ b/review.py
@@ -1,2 +1,5 @@
 def review(payload):
-    return {"ok": True}
+    diff = payload["diff"]
+    prompt = f"Review: {diff}"
+    answer = llm.generate(prompt)
+    return answer
`,
  clean: `diff --git a/README.md b/README.md
--- a/README.md
+++ b/README.md
@@ -1 +1 @@
-# Review
+# Diff Lens — проверка изменений
`
};
