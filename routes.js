import express from "express";

const router = express.Router();

// Mock data (Volatile in-memory)
let vehicles = [];
let dispatchRecords = [];
let dispatchHistories = [];

router.get("/", (req, res) => {
    res.redirect("/dispatch/info");
});

/* 배차관리 */
router.get("/dispatch/info", (req, res) => {
  res.render("pages/배차관리/배차정보", { vehicles });
});

router.get("/dispatch/info/ins", (req, res) => {
  res.render("pages/배차관리/배차정보_INS");
});

router.post("/dispatch/info/ins", (req, res) => {
    const newVehicle = {
        id: Date.now(),
        name: req.body.vehicle_name,
        type: req.body.vehicle_type,
        no: req.body.vehicle_no,
        note: req.body.note,
        regDate: new Date().toISOString().slice(0, 19).replace("T", " ")
    };
    vehicles.push(newVehicle);
    res.redirect("/dispatch/info");
});

router.get("/dispatch/register", (req, res) => {
  res.render("pages/배차관리/배차등록", { dispatchRecords, vehicles });
});

router.get("/dispatch/register/ins", (req, res) => {
  res.render("pages/배차관리/배차등록_INS", { vehicles });
});

router.post("/dispatch/register/ins", (req, res) => {
    const newRecord = {
        id: Date.now(),
        dispatchDate: req.body.dispatchDate,
        startTime: req.body.startTime,
        endTime: req.body.endTime,
        vehicleId: req.body.vehicleId,
        driver: req.body.driver,
        destination: req.body.destination,
        purpose: req.body.purpose,
        note: req.body.note,
        status: "배차완료"
    };
    dispatchRecords.push(newRecord);
    
    dispatchHistories.push({
        id: Date.now(),
        ...newRecord
    });
    
    res.redirect("/dispatch/register");
});

router.get("/dispatch/history", (req, res) => {
  res.render("pages/배차관리/배차이력관리", { dispatchHistories });
});

export default router;
