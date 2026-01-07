/*
 * 
 *  20.12.16 findkey
 * 
 *  터치PC/pda에서 사용할 공용 스크립트
 * 
 * 
 */


var sc_position = 0;


$(function() {
	

	$("#sc-up").on("click", function() {
		$("body").scrollTop(sc_position - 300);
		sc_position = $(document).scrollTop();
	});

	$("#sc-dw").on("click", function() {
		$("body").scrollTop(sc_position + 300);
		sc_position = $(document).scrollTop();
	});
	
});




//로그아웃
function logout(dept_code) {
/*
	$.ajax({
		url : "/tablet/logout.do",
		type : 'post',
		async : false,
		cache : false,
		data : "",
		success : function(data){
			if(data == "success") {
				location.href="/tablet/main.do";
			}

		}
	});
	*/
	$.ajax({
		url : "/tablet/logout.do",
		type : 'post',
		async : false,
		cache : false,
		data : {
			dept_code : dept_code
		},
		success : function(data){
			if(data == "success") {
				location.href = "/tablet/selectWorker.do?dept_code=" + dept_code
			}

		}
	});
}



//스캔 모달 레이어
function layer_open(el){
	
  var temp = $('#' + el);
  var bg = temp.prev().hasClass('bg');

  if(bg) {
	     $('.layer').fadeIn();
  } else {
	     temp.fadeIn();
  }
 
  if (temp.outerHeight() < $(document).height()) {
	     temp.css('margin-top', '-'+temp.outerHeight()/2+'px');
  } else {
	     temp.css('top', '0px');
  }
  
  if (temp.outerWidth() < $(document).width()) {
	     temp.css('margin-left', '-'+temp.outerWidth()/2+'px');
  } else {
	     temp.css('left', '0px');
  }
 
  temp.find('a.cbtn').click(function(e){
       if(bg) {
	          $('.layer').fadeOut();
       } else {
	          temp.fadeOut();
       }
       
       e.preventDefault();
  });
 
  $('.bg').click( function(e){  // 배경을 클릭하면 레이어를 사라지게 하는 이벤트 핸들러
       $('.layer').fadeOut();
       e.preventDefault();
  });
 
  $("#_close, #_cancel").click( function(e){  // 배경을 클릭하면 레이어를 사라지게 하는 이벤트 핸들러
      $('.layer').fadeOut();
      e.preventDefault();
 });
};

function ChkIsNull(str) {
	if (str == null) return true;
	if (str == "NaN") return true;
	if (new String(str).valueOf() == "undefined") return true;
	var chkStr = new String(str);
	if( chkStr.valueOf() == "undefined" ) return true;
	if (chkStr == null) return true;
	if (chkStr.toString().length == 0 ) return true;
	return false;
}

function ChkIsNotNull(str) {
	if (str == null) return false;
	if (str == "NaN") return false;
	if (new String(str).valueOf() == "undefined") return false;
	var chkStr = new String(str);
	if( chkStr.valueOf() == "undefined" ) return false;
	if (chkStr == null) return false;
	if (chkStr.toString().length == 0 ) return false;
	return true;
}

