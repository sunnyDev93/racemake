// Excerpt from the Racemake native recorder (telemetry encoding).
// This is the reference for how raw wire values should be interpreted.

use serde::Serialize;

#[derive(Serialize)]
pub struct TelemetryFrame {
    /// Milliseconds since recording start (NOT seconds).
    pub ts: u64,
    pub lap: u32,
    /// Normalised distance around the lap [0.0, 1.0).
    pub pos: f32,
    /// Speed in km/h.
    pub spd: f32,
    /// Throttle position [0.0, 1.0].
    pub thr: f32,
    /// Brake pressure [0.0, 1.0].
    pub brk: f32,
    /// Steering wheel angle in degrees (NOT normalised -1..1).
    pub str: f32,
    pub gear: i32,
    pub rpm: f32,
    pub tyres: TyreTemps,
}

#[derive(Serialize)]
pub struct TyreTemps {
    /// Surface temperature in 0.1 °C (deci-degrees). Divide by 10 for °C.
    pub fl: u16,
    pub fr: u16,
    pub rl: u16,
    pub rr: u16,
}

impl TelemetryFrame {
    pub fn from_sim_sample(sample: &SimSample, start_ms: u64) -> Self {
        Self {
            ts: sample.session_time_ms.saturating_sub(start_ms),
            lap: sample.lap_number,
            pos: sample.normalised_track_position,
            spd: sample.speed_kmh,
            thr: sample.throttle,
            brk: sample.brake,
            // Sim reports wheel angle in degrees; we pass it through as-is.
            str: sample.steering_deg,
            gear: sample.gear,
            rpm: sample.engine_rpm,
            tyres: TyreTemps {
                fl: (sample.tyre_temp_fl_c * 10.0) as u16,
                fr: (sample.tyre_temp_fr_c * 10.0) as u16,
                rl: (sample.tyre_temp_rl_c * 10.0) as u16,
                rr: (sample.tyre_temp_rr_c * 10.0) as u16,
            },
        }
    }
}
