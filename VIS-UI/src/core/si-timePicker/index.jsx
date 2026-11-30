import React from "react";
import { TextField } from "@mui/material";
import { DateTimePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs from "dayjs";

const SiDateTimePicker = ({
  value,
  onChange,
  error,
  placeholder,
  ...props
}) => {
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DateTimePicker
        {...props}
        value={value ? dayjs(value) : null}
        onChange={onChange}
        inputFormat="DD-MM-YYYY HH:mm"
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder={placeholder}
            error={error}
            fullWidth
            size="small"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: "#F4F5F9", // same as Input
                borderRadius: "6px", // match your Input radius
                fontSize: "12px",
                height: "36px", // matches h-9
                paddingRight: "8px",

                "& fieldset": {
                  borderColor: "#DBDCDE", // default border
                },
                "&:hover fieldset": {
                  borderColor: "#DBDCDE", // hover
                },
                "&.Mui-focused fieldset": {
                  borderColor: "#DBDCDE", // focus
                  boxShadow: "0 0 0 3px rgba(219, 220, 222, 0.4)", // mimic focus-visible:ring
                },
                "&.Mui-disabled fieldset": {
                  borderColor: "transparent", // disabled no border
                },
              },
              "& .MuiInputBase-input": {
                color: "#89868D", // same text color
                fontSize: "12px",
                padding: "7px 12px", // same as py-[7px] px-3
              },
              "& .MuiInputBase-input::placeholder": {
                color: "#89868D",
                opacity: 0.7, // match Input placeholder
              },
              "& .MuiSvgIcon-root": {
                color: "#89868D", // calendar/clock icon color
                fontSize: "18px",
              },
            }}
            InputLabelProps={{
              shrink: false,
              style: { display: "none" }, // hide label
            }}
          />
        )}
      />
    </LocalizationProvider>
  );
};

export default SiDateTimePicker;
