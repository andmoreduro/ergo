/// Whether a template input would print anything. Text is visible when it is not
/// blank and a container when something inside it is; any other element (equation,
/// citation, image…) is visible by itself.
#let has-visible-content(val) = {
  if val == none { return false }
  if type(val) == str { return val.trim() != "" }
  if type(val) == array { return val.any(has-visible-content) }
  if type(val) != content { return true }
  if val == [] or val == [ ] { return false }
  if val.has("text") { return val.text.trim() != "" }
  if val.has("children") { return val.children.any(has-visible-content) }
  if val.has("body") { return has-visible-content(val.body) }
  if val.has("child") { return has-visible-content(val.child) }
  val.func() not in (parbreak, linebreak, h, v, metadata)
}
