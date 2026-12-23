# Өдөр бүр ажиллах даалгаврыг Windows-ийн Task Scheduler-т бүртгэнэ
param([switch]$Remove)
$name = 'Laa MSE data'
if ($Remove) {
    # Автомат горимыг болиулна
    Unregister-ScheduledTask -TaskName $name -Confirm:$false
    Write-Host 'Avtomat shinechlelt boligdloo.'
    exit
}
# Төслийн хавтас = энэ файлын эцэг хавтас
$root = Split-Path -Parent $PSScriptRoot
# Ажиллуулах команд: цонх гаргахгүйгээр шинэчлэгчийг дуудна
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c ""' + $root + '\1-shinechleh.bat" auto"') -WorkingDirectory $root
# Өдөр бүр 21:30, мөн компьютерт нэвтрэх бүрд
$daily = New-ScheduledTaskTrigger -Daily -At '21:30'
$logon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$logon.Delay = 'PT5M'
# Компьютер унтраастай үед өнгөрсөн бол дараагийн асалтад шууд нөхөж ажиллана
$set = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Action $action -Trigger $daily, $logon -Settings $set -Force -ErrorAction Stop | Out-Null
Write-Host 'Bolloo. Odor bur 21:30-d ooroo shinechilne.'
