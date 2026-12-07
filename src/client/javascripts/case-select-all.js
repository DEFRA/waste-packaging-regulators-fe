const SELECT_ALL_SELECTOR = 'input[type="checkbox"][data-case-select-all]'
const SELECT_ITEM_SELECTOR = 'input[type="checkbox"][data-case-select-item]'

function syncSelectAllState(selectAll, itemCheckboxes) {
  const checkedCount = itemCheckboxes.filter((item) => item.checked).length
  const totalCount = itemCheckboxes.length
  selectAll.checked = totalCount > 0 && checkedCount === totalCount
  selectAll.indeterminate = checkedCount > 0 && checkedCount < totalCount
}

export function initCaseSelectAll() {
  const selectAllCheckboxes = document.querySelectorAll(SELECT_ALL_SELECTOR)

  for (const selectAll of selectAllCheckboxes) {
    const scope = selectAll.closest('form') ?? document
    const itemCheckboxes = Array.from(
      scope.querySelectorAll(SELECT_ITEM_SELECTOR)
    )

    selectAll.addEventListener('change', () => {
      for (const item of itemCheckboxes) {
        item.checked = selectAll.checked
      }
      selectAll.indeterminate = false
    })

    for (const item of itemCheckboxes) {
      item.addEventListener('change', () => {
        syncSelectAllState(selectAll, itemCheckboxes)
      })
    }

    syncSelectAllState(selectAll, itemCheckboxes)
  }
}
