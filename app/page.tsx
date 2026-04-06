"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import mapboxgl from "mapbox-gl"
import "mapbox-gl/dist/mapbox-gl.css"
import {
  MapPin,
  Upload,
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ImageIcon,
  FileText,
  User,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type LocationStatus = "loading" | "granted" | "denied" | "error"
type FacilityOption = "inside" | "outside" | null

interface UploadedImage {
  file: File
  preview: string
}

interface CheckOutPayload {
  workerId: string
  facilityOption: FacilityOption
  notes?: string
  coordinates: { lat: number; lng: number } | null
  timestamp: string
  images: Array<{
    name: string
    type: string
    size: number
    dataUrl: string
  }>
}

export default function WorkerCheckOut() {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<mapboxgl.Map | null>(null)
  const marker = useRef<mapboxgl.Marker | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [locationStatus, setLocationStatus] = useState<LocationStatus>("loading")
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | null>(null)
  const [workerId, setWorkerId] = useState("")
  const [facilityOption, setFacilityOption] = useState<FacilityOption>(null)
  const [notes, setNotes] = useState("")
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [currentTime, setCurrentTime] = useState<string | null>(null)

  const mapboxToken =
    process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() ||
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() ||
    ""

  const isFormValid = workerId.trim() !== "" && facilityOption !== null && locationStatus === "granted"

  const resetForm = () => {
    setWorkerId("")
    setFacilityOption(null)
    setNotes("")
    setUploadedImages([])
    setIsSuccess(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const initializeMap = useCallback(
    (lat: number, lng: number) => {
      if (!mapContainer.current || map.current) return
      if (!mapboxToken) {
        setLocationStatus("error")
        toast.error("Missing NEXT_PUBLIC_MAPBOX_TOKEN")
        return
      }

      mapboxgl.accessToken = mapboxToken

      map.current = new mapboxgl.Map({
        container: mapContainer.current,
        style: "mapbox://styles/mapbox/light-v11",
        center: [lng, lat],
        zoom: 16,
        attributionControl: false,
      })

      map.current.addControl(new mapboxgl.NavigationControl(), "top-right")

      marker.current = new mapboxgl.Marker({
        color: "#1e40af",
      })
        .setLngLat([lng, lat])
        .addTo(map.current)
    },
    [mapboxToken]
  )

  const updateMarkerPosition = useCallback((lat: number, lng: number) => {
    if (marker.current) {
      marker.current.setLngLat([lng, lat])
    }
    if (map.current) {
      map.current.flyTo({ center: [lng, lat], zoom: 16 })
    }
  }, [])

  useEffect(() => {
    setCurrentTime(new Date().toLocaleString())
    const interval = setInterval(() => {
      setCurrentTime(new Date().toLocaleString())
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationStatus("error")
      return
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords
        setCoordinates({ lat: latitude, lng: longitude })
        setLocationStatus("granted")

        if (!map.current) {
          initializeMap(latitude, longitude)
        } else {
          updateMarkerPosition(latitude, longitude)
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setLocationStatus("denied")
        } else {
          setLocationStatus("error")
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    )

    return () => {
      navigator.geolocation.clearWatch(watchId)
      if (map.current) {
        map.current.remove()
        map.current = null
      }
      marker.current = null
    }
  }, [initializeMap, updateMarkerPosition])

  const fileToDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve((reader.result as string) || "")
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`))
      reader.readAsDataURL(file)
    })

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    try {
      const loadedImages = await Promise.all(
        files.map(async (file) => ({
          file,
          preview: await fileToDataUrl(file),
        }))
      )

      setUploadedImages((prev) => [...prev, ...loadedImages])
    } catch (error) {
      console.error("[Image Upload Error]", error)
      toast.error("Failed to process one or more images")
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }

  const removeImage = (index: number) => {
    setUploadedImages((prev) => prev.filter((_, i) => i !== index))
  }

  const handleCheckOut = async () => {
    if (!isFormValid) {
      toast.error("Please complete the required fields before checking out")
      return
    }

    const payload: CheckOutPayload = {
      workerId: workerId.trim(),
      facilityOption,
      notes: notes.trim() || undefined,
      coordinates,
      timestamp: new Date().toISOString(),
      images: uploadedImages.map(({ file, preview }) => ({
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl: preview,
      })),
    }

    try {
      setIsSubmitting(true)

      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      })

      const result = await response.json().catch(() => null)

      if (!response.ok || !result?.ok) {
        const errorMessage = result?.error || result?.details || "Failed to send check-out data"
        throw new Error(errorMessage)
      }

      toast.success("Check-out completed successfully")
      setIsSuccess(true)
    } catch (error) {
      console.error("[Check-Out Submission Error]", error)
      toast.error(error instanceof Error ? error.message : "Failed to send check-out data")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-muted/30 to-muted/50 flex items-center justify-center p-4">
        <div className="text-center animate-in fade-in zoom-in duration-500">
          <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
            <CheckCircle2 className="w-12 h-12 text-emerald-600" />
          </div>
          <h1 className="text-4xl font-bold text-foreground mb-2">DONE</h1>
          <p className="text-muted-foreground text-lg mb-6">Check-out completed successfully</p>
          <Button onClick={resetForm} className="h-12 rounded-xl px-6 text-base font-semibold">
            New Check-Out
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-muted/30 to-muted/50">
      <div className="max-w-lg mx-auto">
        <div className="relative">
          <div ref={mapContainer} className="w-full h-[280px] bg-muted" />

          {locationStatus === "loading" && (
            <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center">
              <Loader2 className="w-10 h-10 text-primary animate-spin mb-3" />
              <p className="text-sm font-medium text-foreground">Detecting your location...</p>
              <p className="text-xs text-muted-foreground mt-1">Please allow location access</p>
            </div>
          )}

          {(locationStatus === "denied" || locationStatus === "error") && (
            <div className="absolute inset-0 bg-background/95 backdrop-blur-sm flex flex-col items-center justify-center p-6">
              <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="w-8 h-8 text-amber-600" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">Location Access Required</h3>
              <p className="text-sm text-muted-foreground text-center max-w-xs">
                {locationStatus === "denied"
                  ? "Please enable location permissions in your browser settings to use this feature."
                  : mapboxToken
                    ? "Unable to detect your location. Please check your device settings."
                    : "Missing Mapbox token. Add NEXT_PUBLIC_MAPBOX_TOKEN in Vercel or .env.local."}
              </p>
              <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>
                Try Again
              </Button>
            </div>
          )}

          {locationStatus === "granted" && coordinates && (
            <div className="absolute bottom-3 left-3 bg-background/95 backdrop-blur-sm rounded-lg px-3 py-2 shadow-lg flex items-center gap-2">
              <MapPin className="w-4 h-4 text-primary" />
              <span className="text-xs font-medium text-foreground">
                {coordinates.lat.toFixed(6)}, {coordinates.lng.toFixed(6)}
              </span>
            </div>
          )}
        </div>

        <div className="p-4 space-y-5">
          <div className="bg-card rounded-2xl p-4 shadow-sm border border-border/50">
            <Label htmlFor="workerId" className="flex items-center gap-2 text-sm font-medium text-foreground mb-3">
              <User className="w-4 h-4 text-muted-foreground" />
              Worker ID
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="workerId"
              type="text"
              placeholder="Enter your worker ID"
              value={workerId}
              onChange={(e) => setWorkerId(e.target.value)}
              className="h-12 rounded-xl bg-muted/50 border-0 focus-visible:ring-2 focus-visible:ring-primary/20"
            />
          </div>

          <div className="bg-card rounded-2xl p-4 shadow-sm border border-border/50">
            <Label className="flex items-center gap-2 text-sm font-medium text-foreground mb-3">
              <MapPin className="w-4 h-4 text-muted-foreground" />
              Location Type
              <span className="text-destructive">*</span>
            </Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFacilityOption("inside")}
                className={cn(
                  "h-12 rounded-xl font-medium text-sm transition-all duration-200",
                  facilityOption === "inside"
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted"
                )}
              >
                Inside Facility
              </button>
              <button
                type="button"
                onClick={() => setFacilityOption("outside")}
                className={cn(
                  "h-12 rounded-xl font-medium text-sm transition-all duration-200",
                  facilityOption === "outside"
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted"
                )}
              >
                Outside Facility
              </button>
            </div>
          </div>

          <div className="bg-card rounded-2xl p-4 shadow-sm border border-border/50">
            <Label className="flex items-center gap-2 text-sm font-medium text-foreground mb-3">
              <ImageIcon className="w-4 h-4 text-muted-foreground" />
              Attach Images
            </Label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-24 rounded-xl border-2 border-dashed border-border hover:border-primary/50 bg-muted/30 hover:bg-muted/50 transition-all duration-200 flex flex-col items-center justify-center gap-2"
            >
              <Upload className="w-6 h-6 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Tap to upload images</span>
            </button>

            {uploadedImages.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-3">
                {uploadedImages.map(({ preview, file }, index) => (
                  <div key={`${file.name}-${index}`} className="relative aspect-square rounded-xl overflow-hidden group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt={`Preview ${index + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      className="absolute top-1 right-1 w-6 h-6 bg-background/90 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="w-3 h-3 text-foreground" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-card rounded-2xl p-4 shadow-sm border border-border/50">
            <Label htmlFor="notes" className="flex items-center gap-2 text-sm font-medium text-foreground mb-3">
              <FileText className="w-4 h-4 text-muted-foreground" />
              Notes
            </Label>
            <Textarea
              id="notes"
              placeholder="Write any notes here..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-[100px] rounded-xl bg-muted/50 border-0 focus-visible:ring-2 focus-visible:ring-primary/20 resize-none"
            />
          </div>

          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Clock className="w-4 h-4" />
            <span>{currentTime ?? ""}</span>
          </div>

          <Button
            onClick={handleCheckOut}
            disabled={!isFormValid || isSubmitting}
            className="w-full h-14 rounded-2xl text-base font-semibold shadow-lg hover:shadow-xl transition-all duration-200 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Processing...
              </>
            ) : (
              "Check Out"
            )}
          </Button>

          {!isFormValid && (
            <div className="text-center text-xs text-muted-foreground space-y-1">
              {locationStatus !== "granted" && <p>Location access is required</p>}
              {workerId.trim() === "" && <p>Worker ID is required</p>}
              {facilityOption === null && <p>Please select inside or outside facility</p>}
            </div>
          )}

          <div className="h-4" />
        </div>
      </div>
    </div>
  )
}
