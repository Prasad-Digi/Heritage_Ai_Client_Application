const XLSX = require("xlsx");

const readClaimsExcel = (fileName) => {
  const workbook = XLSX.readFile(fileName, {
    cellDates: true,
    dateNF: "dd-mm-yyyy",
  });
  const sheetNameList = workbook.SheetNames;
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetNameList[0]]);
  return rows;
};

module.exports = { readClaimsExcel };
